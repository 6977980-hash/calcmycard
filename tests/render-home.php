<?php
/**
 * Prints the homepage template (theme/calcmycard/front-page.php) with the
 * few WordPress functions it needs stubbed, so the tests can check the real
 * markup. Usage: php tests/render-home.php > home.html
 * Script and style paths point at the theme files on disk.
 */
error_reporting( E_ALL );
set_error_handler( function ( $no, $msg, $file, $line ) {
	fwrite( STDERR, "$msg in $file:$line\n" );
	exit( 1 );
} );

$theme = realpath( __DIR__ . '/../theme/calcmycard' );
define( 'ABSPATH', $theme . '/' );
define( 'CMC_THEME_DIR', $theme );
define( 'CMC_THEME_URI', 'file://' . $theme );

function add_action() {}
function add_filter() {}
function apply_filters( $tag, $value ) { return $value; }
function home_url( $path = '' ) { return 'https://calcmycard.com' . $path; }
function esc_url( $s ) { return htmlspecialchars( $s, ENT_QUOTES ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8', false ); }
function esc_attr( $s ) { return esc_html( $s ); }
function wp_kses_post( $s ) { return $s; }
function wp_strip_all_tags( $s ) { return trim( strip_tags( $s ) ); }
function get_queried_object_id() { return 1; }
function get_the_modified_date( $format = '' ) { return 'December 24, 2026'; }
function get_the_date( $format = '' ) { return 'October 4, 2026'; }
function is_front_page() { return true; }
function cmc_is_indexable_request() { return true; }
function cmc_is_embed_request() { return false; }
function get_option( $name ) { return 0; }
function get_theme_mod() { return 0; }
function get_site_icon_url() { return ''; }
function has_site_icon() { return false; }
function get_bloginfo( $what ) { return 'language' === $what ? 'en-US' : 'CalcMyCard'; }
function wp_get_document_title() { return 'Home'; }
function get_post_field( $field, $id ) { return 'home'; }

function get_header() {
	echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Home</title>';
	echo '<link rel="stylesheet" href="' . CMC_THEME_URI . '/style.css"></head><body><main id="cmc-main">';
}
function get_footer() {
	// The homepage nodes Rank Math prints on the live site.
	$rank_math = array(
		'publisher' => array( '@type' => 'Organization', '@id' => home_url( '/#organization' ) ),
		'WebSite'   => array( '@type' => 'WebSite', '@id' => home_url( '/#website' ) ),
		'WebPage'   => array( '@type' => 'CollectionPage', '@id' => home_url( '/#webpage' ) ),
	);
	echo '</main><script type="application/json" id="page-schema">' . json_encode( array_values( cmc_merge_into_rank_math_graph( $rank_math ) ) ) . '</script>';
	foreach ( array( 'finance-math', 'ui-helper', 'home-mini-calc' ) as $js ) {
		echo '<script src="' . CMC_THEME_URI . '/assets/js/' . $js . '.js"></script>';
	}
	echo '</body></html>';
}

foreach ( array( 'data-calculators', 'data-articles', 'schema', 'helpers' ) as $inc ) {
	require $theme . '/inc/' . $inc . '.php';
}
require $theme . '/front-page.php';
