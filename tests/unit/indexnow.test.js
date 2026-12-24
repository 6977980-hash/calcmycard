// IndexNow (inc/indexnow.php) run through PHP with WordPress stubbed, and
// the live monitor's page comparison.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );

const run = ( scenario ) => JSON.parse( execFileSync( 'php', [ path.join( __dirname, '..', 'run-indexnow.php' ), scenario ], { encoding: 'utf8' } ) );

test( 'IndexNow: sends only changed, indexable pages, once', () => {
	const r = run( 'ok' );
	assert.equal( r.requests.length, 1, 'the second run has nothing left to send' );
	const body = r.requests[0];
	assert.equal( body.host, 'calcmycard.com' );
	assert.match( body.key, /^[0-9a-f]{32}$/ );
	assert.equal( body.keyLocation, 'https://calcmycard.com/' + body.key + '.txt' );
	// Page 2 changed; 3 is old, 4 is noindex, 5 changed a minute ago (too soon).
	assert.deepEqual( body.urlList, [ 'https://calcmycard.com/', 'https://calcmycard.com/page-2/' ] );
	assert.equal( r.keyFile, body.key );
	assert.ok( fs.readFileSync( path.join( __dirname, '..', '..', 'theme', 'calcmycard', 'functions.php' ), 'utf8' ).includes( "/inc/indexnow.php'" ) );
} );

test( 'IndexNow: a refused message is sent again, and a staging copy sends nothing', () => {
	assert.equal( run( 'refused' ).requests.length, 2 );
	assert.equal( run( 'staging' ).requests.length, 0 );
} );

test( 'monitor: an old CDN copy counts as a problem only when its content differs', () => {
	const pageDiff = require( '../monitor/page-diff.js' );
	const page = ( o = {} ) => `<html><head><title>${ o.title || 'Payoff' }</title><link rel="canonical" href="https://calcmycard.com/x/"><link href="/wp-content/themes/calcmycard/style.css?ver=${ o.ver || '1.0.45' }"></head>` +
		`<body><p>Rate ${ o.rate || '22.36%' }</p><a href="${ o.href || '/guides/' }">Guides</a></body></html><!-- cached ${ o.at || '08:00' } -->`;
	assert.deepEqual( pageDiff( page(), page( { at: '09:30' } ) ), [] );
	assert.deepEqual( pageDiff( page(), page( { rate: '21.00%' } ) ), [ 'text' ] );
	assert.deepEqual( pageDiff( page(), page( { title: 'New' } ) ), [ 'title' ] );
	assert.deepEqual( pageDiff( page(), page( { href: '/about/' } ) ), [ 'links' ] );
	assert.deepEqual( pageDiff( page(), page( { ver: '1.0.46' } ) ), [ 'theme version' ] );
} );
