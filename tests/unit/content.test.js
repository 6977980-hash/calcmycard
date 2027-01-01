// Content accuracy guards (25 Oct 2026 audit, Phase 3): facts that were
// wrong or missing on the live site stay fixed. Runs offline on the theme
// files.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );

const THEME = path.join( __dirname, '..', '..', 'theme', 'calcmycard' );
const read = ( f ) => fs.readFileSync( path.join( THEME, f ), 'utf8' );
const article = ( slug ) => read( 'content/articles/' + slug + '.html' );

test( 'A25-002: grace period pages cite Regulation Z 1026.54', () => {
	for ( const slug of [ 'credit-card-grace-period-explained', 'how-does-credit-card-interest-work', 'credit-card-glossary', 'statement-balance-vs-current-balance' ] ) {
		assert.ok( article( slug ).includes( '1026.54' ), slug );
	}
	assert.ok( ! article( 'credit-card-grace-period-explained' ).includes( 'already partly paid off' ) );
} );

test( 'A25-012: late fee guide gives the exact 2027 safe harbor', () => {
	const body = article( 'credit-card-late-fees-explained' );
	assert.ok( body.includes( '$30' ) && body.includes( '$41' ) && body.includes( 'For 2027 the safe harbor' ) );
	assert.ok( ! /roughly \$(30|41)|\$30 to \$32/.test( body ), 'no rough ranges' );
} );

test( 'A25-005 / A25-006: homepage FAQ and methodology match what the site does', () => {
	assert.ok( ! read( 'front-page.php' ).includes( 'analytics and advertising' ) );
	assert.ok( ! read( 'content/pages/methodology.html' ).includes( 'promotional deferred-interest structures' ) );
	// The disclaimer under a tool never claims the monthly model for the tools
	// whose method note says daily interest (or no interest at all).
	const fn = read( 'inc/helpers.php' ).match( /function cmc_calc_disclaimer_detail[\s\S]*?\n}/ )[0];
	const before = fn.slice( 0, fn.indexOf( 'monthly-interest model' ) );
	for ( const id of [ 'utilization', 'interestcheck', 'biweekly', 'cashadvance', 'dpr' ] ) {
		assert.ok( before.includes( `'${ id }'` ), id );
	}
	assert.ok( read( 'page-calculator.php' ).includes( "cmc_calc_disclaimer_detail( $calc['calc_id'] )" ) );
	assert.ok( ! read( 'page-calculator.php' ).includes( 'monthly-interest model' ) );
	// GA4 is on: every page that talks about analytics has to say so.
	assert.ok( read( 'functions.php' ).includes( 'G-FVYH8DJVC5' ) );
	for ( const f of [ 'front-page.php', 'inc/page-sync.php', 'content/pages/privacy-policy.html', 'content/pages/terms.html' ] ) {
		assert.ok( ! /no analytics|use analytics today|any analytics service/.test( read( f ) ), f + ' still says no analytics' );
	}
	assert.ok( read( 'content/pages/privacy-policy.html' ).includes( 'Google Analytics Opt-out' ) );
} );

test( 'G-2: the statement balance guide is linked from other pages', () => {
	const slug = 'statement-balance-vs-current-balance';
	const files = [ 'articles', 'calculators', 'pages' ].flatMap( ( d ) =>
		fs.readdirSync( path.join( THEME, 'content', d ) ).map( ( f ) => 'content/' + d + '/' + f ) );
	const from = files.filter( ( f ) => ! f.endsWith( '/' + slug + '.html' ) && read( f ).includes( '/guides/' + slug + '/' ) );
	assert.ok( from.length >= 5, 'linked from ' + from.length + ' page(s)' );
} );

test( 'Minimum payment page answers for Chase, Discover, Citi and Capital One', () => {
	const body = read( 'content/calculators/minimum-payment-calculator.html' );
	assert.ok( body.includes( '<h2>Chase Minimum Payment Calculator</h2>' ) );
	for ( const name of [ 'Discover', 'Citi', 'Capital One' ] ) {
		assert.ok( body.includes( '<h3>' + name + ' minimum payment</h3>' ), name );
	}
	// Discover's round-up is stated wherever its formula is.
	for ( const f of [ 'content/calculators/minimum-payment-calculator.html', 'content/articles/credit-card-minimum-payment-study-2026.html', 'content/articles/how-to-calculate-minimum-payment-formula.html', 'content/pages/methodology.html', 'inc/data-calculators.php' ] ) {
		assert.ok( read( f ).includes( 'rounded up to the next dollar' ), f );
	}
} );

const contentFiles = () => [ 'articles', 'calculators', 'pages' ].flatMap( ( d ) =>
	fs.readdirSync( path.join( THEME, 'content', d ) ).map( ( f ) => 'content/' + d + '/' + f ) );

test( 'M8: About, Methodology and Editorial Policy give the same last review date', () => {
	const iso = read( 'inc/helpers.php' ).match( /'last_review' => '([\d-]+)'/ )[1];
	const date = new Date( iso + 'T00:00:00Z' ).toLocaleDateString( 'en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' } );
	assert.ok( read( 'content/pages/about.html' ).includes( 'were last reviewed on <strong>' + date + '</strong>' ) );
	assert.ok( read( 'content/pages/methodology.html' ).includes( '</a> on ' + date + '.</p>' ) );
	assert.ok( read( 'content/pages/editorial-policy.html' ).includes( 'cited rules was on ' + date + '.' ) );
	// About and the Editorial Policy live in the database, so the sync has to carry the change.
	assert.ok( read( 'inc/page-sync.php' ).split( date ).length > 2 );
} );

test( 'N2: Regulation Z links open the section they name', () => {
	let n = 0;
	for ( const f of [ ...contentFiles(), 'inc/helpers.php' ] ) {
		const src = read( f );
		// CFPB now sends every section address to one general page.
		assert.ok( ! src.includes( 'consumerfinance.gov/rules-policy/regulations/' ), f );
		for ( const m of src.matchAll( /cfr\/text\/12\/1026\.(\d+)"[^>]*>Regulation Z &sect; 1026\.(\d+)/g ) ) {
			assert.equal( m[1], m[2], f );
			n++;
		}
	}
	for ( const m of read( 'inc/helpers.php' ).matchAll( /'regz-1026-(\d+)'[\s\S]*?§ 1026\.(\d+)[\s\S]*?'url'\s*=> '([^']+)'/g ) ) {
		assert.equal( m[1], m[2] );
		assert.equal( m[3], 'https://www.law.cornell.edu/cfr/text/12/1026.' + m[1] );
		n++;
	}
	assert.ok( n >= 20, 'checked ' + n + ' links' );
} );

test( 'H5 / M1 / M5 / L3: printed formulas and rows match the calculators', () => {
	const snowball = read( 'content/calculators/debt-payoff-snowball-avalanche.html' );
	assert.ok( ! snowball.includes( '(stays fixed)' ) && snowball.includes( 'With shrinking minimums: Monthly Budget' ) );
	assert.ok( read( 'content/calculators/credit-card-interest-charge-checker.html' ).includes( '365 (most issuers) or 360' ) );
	assert.ok( read( 'content/calculators/credit-utilization-calculator.html' ).includes( 'max(0, Total Balances' ) );
	// Payment = interest + principal in every row of the example schedule.
	const rows = [ ...read( 'content/calculators/credit-card-interest-calculator.html' ).matchAll( /<tr><td>\d+[^<]*<\/td><td>\$([\d.]+)<\/td><td>\$([\d.]+)<\/td><td>\$([\d.]+)<\/td>/g ) ];
	assert.ok( rows.length >= 8 );
	for ( const r of rows ) {
		const [ paid, interest, principal ] = r.slice( 1 ).map( ( v ) => Math.round( v * 100 ) );
		assert.equal( paid, interest + principal, r[0] );
	}
} );

test( 'Excel guide: each formula gives the result printed next to it', () => {
	const body = article( 'credit-card-interest-calculator-excel-template' );
	const B = 5000, apr = 0.2499, P = 150, r = apr / 12;
	const nper = -Math.log( 1 - B * r / P ) / Math.log( 1 + r );
	const usd = ( v ) => '$' + v.toLocaleString( 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 } );
	const expected = {
		'=ROUND(B4*B5/12,2)': usd( Math.round( B * apr / 12 * 100 ) / 100 ),
		'=ROUND(B4*B5/365*30,2)': usd( B * apr / 365 * 30 ),
		'=ROUNDUP(NPER(B5/12,-B6,B4),0)': String( Math.ceil( nper ) ),
		'=NPER(B5/12,-B6,B4)*B6-B4': usd( nper * P - B ),
		'=PMT(B5/12,24,-B4)': usd( B * r / ( 1 - Math.pow( 1 + r, -24 ) ) ),
	};
	for ( const [ formula, result ] of Object.entries( expected ) ) {
		assert.ok( body.includes( `<code>${ formula }</code></td><td>${ result }</td>` ), formula + ' should be ' + result );
	}
	const img = body.match( /<img src="\/wp-content\/themes\/calcmycard\/([^"]+)"[^>]*alt="[^"]{40,}"/ );
	assert.ok( img && fs.existsSync( path.join( THEME, img[1] ) ) );
} );
