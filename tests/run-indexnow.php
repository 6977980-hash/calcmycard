<?php
/**
 * Runs theme/calcmycard/inc/indexnow.php twice with WordPress stubbed and
 * prints what it sent. Usage: php tests/run-indexnow.php ok|refused|staging
 */
error_reporting( E_ALL );
set_error_handler( function ( $no, $msg, $file, $line ) {
	fwrite( STDERR, "$msg in $file:$line\n" );
	exit( 1 );
} );

$scenario = $argv[1];
$options  = array( 'page_on_front' => 1 );
$requests = array();
$ago      = function ( $seconds ) { return gmdate( 'Y-m-d H:i:s', time() - $seconds ); };
$pages    = array();
// "Since" is two days ago; 1 is the front page.
foreach ( array( 1 => 3600, 2 => 3600, 3 => 864000, 4 => 3600, 5 => 60 ) as $id => $age ) {
	$pages[] = (object) array( 'ID' => $id, 'post_modified_gmt' => $ago( $age ) );
}
$options['cmc_indexnow_last'] = $ago( 172800 );

define( 'ABSPATH', __DIR__ );
define( 'MINUTE_IN_SECONDS', 60 );
define( 'CMC_THEME_DIR', realpath( __DIR__ . '/../theme/calcmycard' ) );

function add_action() {}
function home_url( $path = '' ) { return ( 'staging' === $GLOBALS['scenario'] ? 'https://staging.example.com' : 'https://calcmycard.com' ) . $path; }
function wp_parse_url( $url, $part ) { return parse_url( $url, $part ); }
function wp_unslash( $s ) { return $s; }
function get_option( $name, $default = false ) { return isset( $GLOBALS['options'][ $name ] ) ? $GLOBALS['options'][ $name ] : $default; }
function update_option( $name, $value ) { $GLOBALS['options'][ $name ] = $value; }
function get_posts() { return $GLOBALS['pages']; }
function get_post_meta( $id ) { return 4 === $id ? array( 'noindex', 'follow' ) : ''; }
function get_permalink( $id ) { return home_url( '/page-' . $id . '/' ); }
function wp_json_encode( $v ) { return json_encode( $v ); }
function wp_remote_post( $url, $args ) {
	$GLOBALS['requests'][] = json_decode( $args['body'], true );
	return 'refused' === $GLOBALS['scenario'] ? 429 : 202;
}
function wp_remote_retrieve_response_code( $response ) { return $response; }
function status_header() {}

require CMC_THEME_DIR . '/inc/indexnow.php';
cmc_indexnow_submit();
cmc_indexnow_submit();

// The key file handler exits after printing, so report from a shutdown hook.
$_SERVER['REQUEST_URI'] = '/' . CMC_INDEXNOW_KEY . '.txt';
ob_start();
register_shutdown_function( function () {
	$key = ob_get_clean();
	echo json_encode( array( 'requests' => $GLOBALS['requests'], 'keyFile' => $key ) );
} );
cmc_indexnow_key_file();
