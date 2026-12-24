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
function get_post_field( $field, $id ) { return 'home'; }

function get_header() {
	echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Home</title>';
	echo '<link rel="stylesheet" href="' . CMC_THEME_URI . '/style.css"></head><body><main id="cmc-main">';
}
function get_footer() {
	echo '</main><script type="application/json" id="faq-schema">' . json_encode( cmc_schema_faq_questions( cmc_home_faqs() ) ) . '</script>';
	foreach ( array( 'finance-math', 'ui-helper', 'home-mini-calc' ) as $js ) {
		echo '<script src="' . CMC_THEME_URI . '/assets/js/' . $js . '.js"></script>';
	}
	echo '</body></html>';
}

foreach ( array( 'data-calculators', 'data-articles', 'schema', 'helpers' ) as $inc ) {
	require $theme . '/inc/' . $inc . '.php';
}
require $theme . '/front-page.php';
