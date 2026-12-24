// Homepage content guards: the heading Google ranks stays as it is, every
// calculator is linked, and the numbers agree with the pages they come from.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const loadFinance = require( '../load-finance.js' );

const THEME = path.join( __dirname, '..', '..', 'theme', 'calcmycard' );
const read = ( f ) => fs.readFileSync( path.join( THEME, f ), 'utf8' );
const html = require( '../render-home.js' )();
const main = html.slice( 0, html.indexOf( '</main>' ) );
const slugs = [ ...read( 'inc/data-calculators.php' ).matchAll( /^\t\t\t'slug'\s*=>\s*'([^']+)'/gm ) ].map( ( m ) => m[1] );

test( 'homepage: H1 is unchanged, and every calculator has one card, main four first', () => {
	assert.deepEqual( main.match( /<h1[\s\S]*?<\/h1>/g ), [ '<h1>Credit Card Interest &amp; Payoff Calculators</h1>' ] );
	const cards = [ ...main.matchAll( /<h3><a href="[^"]*\/calculators\/([^/]+)\/"/g ) ].map( ( m ) => m[1] );
	assert.deepEqual( cards.slice( 0, 4 ), [ 'credit-card-interest-calculator', 'credit-card-apr-calculator', 'minimum-payment-calculator', 'credit-card-payoff-calculator' ] );
	assert.deepEqual( [ ...cards ].sort(), [ ...slugs ].sort() );
} );

test( 'homepage: G.19 rates match the average-rate guide and the Interest Calculator FAQ', () => {
	const src = read( 'inc/helpers.php' );
	const g19 = ( key ) => src.match( new RegExp( "'" + key + "'\\s*=> '([^']+)'" ) )[1];
	const guide = read( 'content/articles/average-credit-card-interest-rate-2026.html' );
	assert.ok( guide.includes( `(${ g19( 'released' ) })` ) );
	// The printed release date and the dated Fed link are the same release.
	const day = new Date( g19( 'released' ) + ' UTC' ).toISOString().slice( 0, 10 ).replace( /-/g, '' );
	assert.equal( g19( 'url' ), `https://www.federalreserve.gov/releases/g19/${ day }/` );
	assert.equal( guide.split( g19( 'url' ) ).length - 1, 2 );
	assert.ok( guide.includes( `release dated ${ g19( 'released' ) }` ) );
	assert.equal( main.split( `href="${ g19( 'url' ) }"` ).length - 1, 2 );
	assert.ok( guide.includes( `in ${ g19( 'quarter' ) } was <strong>${ g19( 'assessed' ) }% on accounts that were charged interest</strong> and <strong>${ g19( 'all' ) }% across all accounts</strong>` ) );
	assert.ok( read( 'inc/data-calculators.php' ).includes( `${ g19( 'all' ) }% across all accounts and ${ g19( 'assessed' ) }% on accounts charged interest in ${ g19( 'quarter' ) }` ) );
} );

test( 'homepage: FAQPage schema holds the six visible questions, none from the Interest Calculator', () => {
	const faq = main.match( /<section class="cmc-faq"[\s\S]*?<\/section>/ )[0];
	const strip = ( s ) => s.replace( /<[^>]+>/g, '' ).replace( /&#0?39;/g, "'" ).trim();
	const visible = [ ...faq.matchAll( /<h3>(.*?)<\/h3><p>(.*?)<\/p>/g ) ].map( ( m ) => [ strip( m[1] ), strip( m[2] ) ] );
	// The graph after merging into Rank Math's: one page node, one FAQPage.
	const graph = JSON.parse( html.match( /id="page-schema">(.*?)<\/script>/ )[1] );
	assert.deepEqual( graph.map( ( n ) => n['@type'] ), [ 'Organization', 'WebSite', 'CollectionPage', 'FAQPage' ] );
	assert.equal( graph[2].mainEntity, undefined );
	const schema = graph[3].mainEntity;
	assert.equal( visible.length, 6 );
	assert.deepEqual( schema.map( ( q ) => [ q.name, q.acceptedAnswer.text ] ), visible );
	assert.ok( ! /&[a-z]+;/.test( JSON.stringify( schema ) ), 'no HTML entities in schema text' );
	const data = read( 'inc/data-calculators.php' );
	const tool = data.slice( 0, data.indexOf( "'credit-card-payoff-calculator' => array(" ) );
	for ( const [ q ] of visible ) {
		assert.ok( ! tool.includes( "'q' => '" + q.replace( /'/g, "\\'" ) ), q );
	}
} );

test( 'homepage: the 26.99% on $3,000 example is worked out right', () => {
	const F = loadFinance();
	const day = 3000 * 0.2699 / 365;
	assert.ok( main.includes( `About ${ F.currencyRounded( 3000 * F.monthlyRate( 26.99 ) ) } a month` ) );
	assert.ok( main.includes( `about ${ F.currencyRounded( 3000 * 0.2699 ) } over a year` ) );
	assert.ok( main.includes( `about ${ F.currency( day ) } a day, which is roughly ${ F.currency( day * 31 ) } in a 31-day` ) );
} );
