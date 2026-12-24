<?php
/**
 * IndexNow: tells Bing (and the other engines that share it) which pages
 * changed, so they don't have to wait for the next crawl.
 *
 * An hourly WP-Cron job sends every published, indexable page whose
 * modified date moved since the last successful send. The content sync in
 * inc/page-sync.php moves that date on real edits only, so unchanged pages
 * are never resubmitted. The homepage body lives in front-page.php, so it is
 * tracked by that file's hash instead.
 *
 * The key is public by design: search engines read it at /{key}.txt to
 * confirm that the sender controls the site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'CMC_INDEXNOW_KEY', '8cbfdb472f940c267589bc488c77b639' );

/** Wait this long after an edit, so the CDN (10 minutes) serves the new copy. */
define( 'CMC_INDEXNOW_DELAY', 15 * MINUTE_IN_SECONDS );

/**
 * Serve /{key}.txt.
 */
function cmc_indexnow_key_file() {
	$path = isset( $_SERVER['REQUEST_URI'] ) ? wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ), PHP_URL_PATH ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
	if ( '/' . CMC_INDEXNOW_KEY . '.txt' !== $path ) {
		return;
	}
	status_header( 200 );
	header( 'Content-Type: text/plain; charset=utf-8' );
	header( 'X-Robots-Tag: noindex' );
	echo CMC_INDEXNOW_KEY; // phpcs:ignore WordPress.Security.EscapeOutput -- constant.
	exit;
}
add_action( 'parse_request', 'cmc_indexnow_key_file', 0 );

function cmc_indexnow_schedule() {
	if ( ! wp_next_scheduled( 'cmc_indexnow_submit' ) ) {
		wp_schedule_event( time() + CMC_INDEXNOW_DELAY, 'hourly', 'cmc_indexnow_submit' );
	}
}
add_action( 'init', 'cmc_indexnow_schedule', 110 );

/**
 * Pages modified after $since and up to $until (GMT, 'Y-m-d H:i:s').
 *
 * @return string[] URLs.
 */
function cmc_indexnow_changed_urls( $since, $until ) {
	$front = (int) get_option( 'page_on_front' );
	$pages = get_posts( array(
		'post_type'      => array( 'page', 'post' ),
		'post_status'    => 'publish',
		'posts_per_page' => -1,
	) );
	$urls = array();
	foreach ( $pages as $page ) {
		if ( (int) $page->ID === $front || $page->post_modified_gmt <= $since || $page->post_modified_gmt > $until ) {
			continue;
		}
		if ( in_array( 'noindex', (array) get_post_meta( $page->ID, 'rank_math_robots', true ), true ) ) {
			continue;
		}
		$urls[] = get_permalink( $page->ID );
	}
	return $urls;
}

function cmc_indexnow_submit() {
	$host = wp_parse_url( home_url( '/' ), PHP_URL_HOST );
	if ( 'calcmycard.com' !== $host ) {
		return; // Never announce a staging copy.
	}
	// The first run starts at Dec 24, 2026, the day this was added.
	$since = get_option( 'cmc_indexnow_last', '2026-12-24 00:00:00' );
	$until = gmdate( 'Y-m-d H:i:s', time() - CMC_INDEXNOW_DELAY );
	$urls  = cmc_indexnow_changed_urls( $since, $until );

	$home = md5_file( CMC_THEME_DIR . '/front-page.php' );
	if ( get_option( 'cmc_indexnow_home' ) !== $home ) {
		array_unshift( $urls, home_url( '/' ) );
	}
	if ( ! $urls ) {
		return;
	}

	$response = wp_remote_post( 'https://api.indexnow.org/indexnow', array(
		'timeout' => 15,
		'headers' => array( 'Content-Type' => 'application/json; charset=utf-8' ),
		'body'    => wp_json_encode( array(
			'host'        => $host,
			'key'         => CMC_INDEXNOW_KEY,
			'keyLocation' => home_url( '/' . CMC_INDEXNOW_KEY . '.txt' ),
			'urlList'     => $urls,
		) ),
	) );
	// 200 = accepted, 202 = accepted while the key is checked. On anything
	// else the options stay as they are and the next hourly run tries again.
	if ( in_array( (int) wp_remote_retrieve_response_code( $response ), array( 200, 202 ), true ) ) {
		update_option( 'cmc_indexnow_last', $until, false );
		update_option( 'cmc_indexnow_home', $home, false );
	}
}
add_action( 'cmc_indexnow_submit', 'cmc_indexnow_submit' );
