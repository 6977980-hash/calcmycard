// Share-link privacy (24 Dec 2026 audit check, H3): calculator inputs in a
// share link never reach Google Analytics, as the Privacy Policy says. Runs
// the inline scripts from functions.php in a small fake browser.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const PHP = fs.readFileSync( path.join( __dirname, '..', '..', 'theme', 'calcmycard', 'functions.php' ), 'utf8' );
const script = ( start ) => {
	const from = PHP.indexOf( '>', PHP.indexOf( start ) ) + 1;
	return PHP.slice( from, PHP.indexOf( '</script>', from ) ).replace( /<\?php[\s\S]*?\?>/g, 'G-TEST' );
};

function run( code, url, referrer ) {
	const u = new URL( url );
	const box = {
		location: { origin: u.origin, pathname: u.pathname, search: u.search },
		document: { referrer: referrer || '' },
		history: { replaceState: ( a, b, to ) => { box.replaced = to; } },
		Date,
	};
	box.window = box;
	vm.runInNewContext( code, box );
	return box;
}

test( 'H3: analytics gets neither the page query nor a same-site referrer query', () => {
	const ga = script( '<script>\nwindow.dataLayer' );
	const config = ( url, ref ) => {
		const call = run( ga, url, ref ).dataLayer.map( ( a ) => Array.from( a ) ).find( ( a ) => a[0] === 'config' );
		return JSON.parse( JSON.stringify( call[2] ) );
	};
	const S = 'https://calcmycard.com';
	assert.deepEqual( config( S + '/methodology/', S + '/calculators/x/?balance=1234&name-0=Visa' ), {
		page_location: S + '/methodology/', page_referrer: S + '/calculators/x/',
	} );
	assert.deepEqual( config( S + '/calculators/x/?balance=1234&utm_source=a', 'https://www.google.com/' ), {
		page_location: S + '/calculators/x/?utm_source=a',
	} );
} );

test( 'H3: an old "?" share link moves its inputs after "#"', () => {
	const clean = script( '<script id="cmc-clean-share-link"' );
	const U = 'https://calcmycard.com/calculators/x/';
	assert.equal( run( clean, U + '?balance=1234&name-0=A+B&utm_source=a' ).replaced, '/calculators/x/?utm_source=a#balance=1234&name-0=A+B' );
	assert.equal( run( clean, U + '?embed=1&balance=9' ).replaced, '/calculators/x/?embed=1#balance=9' );
	assert.equal( run( clean, U + '?utm_source=a&gclid=b' ).replaced, undefined );
	assert.equal( run( clean, U ).replaced, undefined );
	// It has to run before the analytics tag (wp_head priority 2).
	assert.ok( PHP.includes( "add_action( 'wp_head', 'cmc_clean_share_link_url', 1 )" ) );
} );
