// Browser tests: every calculator script runs in real Chromium on a small
// harness page (the theme's own JS files, the same mount <div> the page
// template prints), including "Copy link to these results" round trips.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { pathToFileURL } = require( 'node:url' );
const { chromium } = require( 'playwright' );

const JS = path.join( __dirname, '..', '..', 'theme', 'calcmycard', 'assets', 'js' );
const CALCS = {
	interest: 'calc-interest.js',
	payoff: 'calc-payoff.js',
	minpayment: 'calc-minimum-payment.js',
	balancetransfer: 'calc-balance-transfer.js',
	multidebt: 'calc-multi-debt.js',
	apr: 'calc-apr.js',
	dpr: 'calc-daily-periodic-rate.js',
	extrapayment: 'calc-extra-payment.js',
	introapr: 'calc-intro-apr.js',
	utilization: 'calc-utilization.js',
	consolidationvstransfer: 'calc-consolidation-vs-transfer.js',
	cashadvance: 'calc-cash-advance.js',
	biweekly: 'calc-biweekly.js',
	interestcheck: 'calc-interest-check.js',
	fedrate: 'calc-fed-rate.js',
	deferred: 'calc-deferred-interest.js',
};

const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cmc-e2e-' ) );
const harness = {};
for ( const [ id, file ] of Object.entries( CALCS ) ) {
	const src = ( f ) => pathToFileURL( path.join( JS, f ) ).href;
	const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + id + '</title></head><body>' +
		'<div id="cmc-calc-' + id + '" class="cmc-calculator" data-calc="' + id + '" style="width:760px"></div>' +
		[ 'finance-math.js', 'chart-helper.js', 'ui-helper.js', 'calculators/' + file ].map( ( f ) => '<script src="' + src( f ) + '"></script>' ).join( '' ) +
		'</body></html>';
	const p = path.join( dir, id + '.html' );
	fs.writeFileSync( p, html );
	harness[ id ] = pathToFileURL( p ).href;
}

let browser, context;
test.before( async () => {
	browser = await chromium.launch( process.env.CMC_CHROMIUM ? { executablePath: process.env.CMC_CHROMIUM } : {} );
	context = await browser.newContext();
	// Capture "Copy link" output instead of touching the real clipboard.
	await context.addInitScript( () => {
		window.__copied = null;
		Object.defineProperty( navigator, 'clipboard', { value: { writeText: ( t ) => { window.__copied = t; return Promise.resolve(); } } } );
	} );
} );
test.after( async () => {
	await browser.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

// query: "a=1&b=2" opens an old-style "?" link, "#a=1&b=2" a current one.
async function open( id, query ) {
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( e.message ) );
	page.on( 'console', ( m ) => { if ( m.type() === 'error' ) { errors.push( m.text() ); } } );
	await page.goto( harness[ id ] + ( query ? ( query[0] === '#' ? '' : '?' ) + query : '' ) );
	await page.waitForFunction( () => document.readyState === 'complete' );
	page.errors = errors;
	return page;
}

const text = ( page, sel ) => page.locator( sel ).first().textContent().then( ( t ) => ( t || '' ).trim() );
const shown = ( page, sel ) => page.locator( sel ).first().isVisible();

// Set a field, fire the same events a user's typing does, and wait past
// the 120 ms debounce.
async function set( page, id, value ) {
	await page.evaluate( ( [ id, value ] ) => {
		const el = document.getElementById( id );
		el.value = value;
		el.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		el.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	}, [ id, String( value ) ] );
	await page.waitForTimeout( 250 );
}

async function statTexts( page ) {
	return page.$$eval( '.cmc-stat-value', ( els ) => els.map( ( e ) => e.textContent.trim() ) );
}

for ( const id of Object.keys( CALCS ) ) {
	test( id + ': renders defaults with results and no errors', async () => {
		const page = await open( id );
		assert.deepEqual( page.errors, [] );
		assert.equal( await shown( page, '#results' ), true );
		assert.equal( await shown( page, '.cmc-calc-error' ), false );
		const stats = await statTexts( page );
		assert.ok( stats.length >= 3 );
		stats.forEach( ( s ) => assert.ok( s && s !== '—' || stats.some( ( x ) => /\$|%|month|year/.test( x ) ), id + ' stat empty' ) );
		await page.close();
	} );

	test( id + ': "Copy link" round-trips to the same results', async () => {
		const page = await open( id );
		// Change one number so the link carries non-default inputs.
		const first = await page.$eval( '.cmc-calculator input[type=number]', ( el ) => el.id );
		const val = Number( await page.$eval( '#' + first, ( el ) => el.value ) );
		await set( page, first, val > 0 ? Math.round( val * 1.1 * 100 ) / 100 : 1 );
		const before = await statTexts( page );
		await page.click( '.cmc-share-bar button' );
		await page.waitForFunction( () => window.__copied );
		const link = await page.evaluate( () => window.__copied );
		assert.ok( ! link.includes( '?' ), 'inputs stay out of the query' );
		const query = '#' + link.split( '#' )[1];
		assert.ok( query.includes( first + '=' ), 'link carries ' + first );
		const again = await open( id, query );
		assert.deepEqual( await statTexts( again ), before );
		assert.deepEqual( again.errors, [] );
		await page.close();
		await again.close();
	} );
}

test( 'payoff: page example $5,000 at 22.99% paying $175', async () => {
	const page = await open( 'payoff', 'mode=time&balance=5000&apr=22.99&payment=175' );
	assert.equal( await text( page, '#stat-months' ), '3 years, 6 months' );
	assert.equal( await text( page, '#stat-interest' ), '$2,310.32' );
	assert.equal( await text( page, '#stat-total' ), '$7,310.32' );
	await set( page, 'mode', 'goal' );
	await set( page, 'months', 24 );
	assert.equal( await text( page, '#stat-payment' ), '$261.85' );
	await page.close();
} );

test( 'extra payment: page example $5,000 at 22.99%, $150 + $50', async () => {
	const page = await open( 'extrapayment', 'balance=5000&apr=22.99&payment=150&extra=50' );
	assert.equal( await text( page, '#stat-months-saved' ), '19 months' );
	assert.equal( await text( page, '#stat-interest-saved' ), '$1,174.21' );
	await page.close();
} );

test( 'FIX-006: Discover share link uses the $20 + interest formula', async () => {
	const page = await open( 'minpayment', 'balance=3500&apr=23.99&issuer=discover&method=percent_plus_interest&percent=2&floor=35' );
	assert.equal( await text( page, '#stat-min' ), '$90.00' );
	assert.equal( await text( page, '#stat-months' ), '13 years, 7 months' );
	assert.equal( await text( page, '#stat-interest' ), '$5,966.83' );
	// Same numbers as picking Discover by hand.
	const byHand = await open( 'minpayment', 'balance=3500&apr=23.99' );
	await byHand.selectOption( '#issuer', 'discover' );
	await byHand.waitForTimeout( 250 );
	assert.equal( await text( byHand, '#stat-min' ), '$90.00' );
	await page.close();
	await byHand.close();
} );

test( 'FIX-011: minimum formula label explains the "% below if higher" rule', async () => {
	const page = await open( 'minpayment' );
	assert.equal( await text( page, '#method option[value=percent_plus_interest]' ), 'Interest + 1% of balance, or the % below if higher' );
	await page.close();
} );

test( 'FIX-007: multi-card share link keeps 4+ cards and removed cards stay removed', async () => {
	const q = 'name-0=A&balance-0=1000&apr-0=20&minpay-0=30&name-1=B&balance-1=2000&apr-1=25&minpay-1=50' +
		'&name-3=D&balance-3=3000&apr-3=18&minpay-3=60&name-4=E&balance-4=400&apr-4=29&minpay-4=25&extra=100';
	const page = await open( 'multidebt', q );
	const names = await page.$$eval( '.cmc-card-row input[type=text]', ( els ) => els.map( ( e ) => e.value ) );
	assert.deepEqual( names, [ 'A', 'B', 'D', 'E' ] );
	assert.equal( await page.$eval( '#balance-4', ( e ) => e.value ), '400' );
	// A newly added card gets an unused index.
	await page.click( '#add-card' );
	assert.equal( await page.locator( '#name-5' ).count(), 1 );
	// And the link it produces round-trips.
	await page.click( '.cmc-share-bar button' );
	await page.waitForFunction( () => window.__copied );
	const again = await open( 'multidebt', '#' + ( await page.evaluate( () => window.__copied ) ).split( '#' )[1] );
	assert.equal( await again.locator( '.cmc-card-row' ).count(), 5 );
	assert.deepEqual( await statTexts( again ), await statTexts( page ) );
	await page.close();
	await again.close();
} );

test( 'FIX-007: utilization share link rebuilds its rows', async () => {
	const q = 'uname-0=X&ubal-0=100&ulimit-0=1000&uname-2=Z&ubal-2=900&ulimit-2=1000&uname-3=W&ubal-3=0&ulimit-3=3000';
	const page = await open( 'utilization', q );
	const names = await page.$$eval( '.cmc-util-row input[type=text]', ( els ) => els.map( ( e ) => e.value ) );
	assert.deepEqual( names, [ 'X', 'Z', 'W' ] );
	assert.equal( await text( page, '#stat-overall' ), '20.0%' );
	await page.close();
} );

const NEGATIVE = {
	interest: 'apr', payoff: 'apr', minpayment: 'percent', balancetransfer: 'feePercent', multidebt: 'apr-0',
	apr: 'apr', dpr: 'balance', extrapayment: 'extra', introapr: 'plannedPayment', utilization: 'ubal-0',
	consolidationvstransfer: 'originationFee', cashadvance: 'feePercent', biweekly: 'apr', interestcheck: 'apr', fedrate: 'apr',
	deferred: 'payment',
};
for ( const [ id, field ] of Object.entries( NEGATIVE ) ) {
	test( 'FIX-008: ' + id + ' rejects a negative ' + field + ' and hides results', async () => {
		const page = await open( id );
		await set( page, field, -5 );
		assert.equal( await shown( page, '.cmc-calc-error' ), true );
		assert.equal( await shown( page, '#results' ), false );
		await page.close();
	} );
}

// A25-013: every APR field stops at 100% (1e12 used to print "Infinity%").
const APR_FIELD = {
	interest: 'apr', payoff: 'apr', minpayment: 'apr', balancetransfer: 'goToApr', multidebt: 'apr-0',
	apr: 'apr', dpr: 'apr', extrapayment: 'apr', introapr: 'goToApr', consolidationvstransfer: 'loanApr',
	cashadvance: 'apr', biweekly: 'apr', interestcheck: 'apr', fedrate: 'apr', deferred: 'apr',
};
for ( const [ id, field ] of Object.entries( APR_FIELD ) ) {
	test( 'A25-013: ' + id + ' rejects an APR over 100%', async () => {
		const page = await open( id );
		await set( page, field, 1e12 );
		assert.equal( await text( page, '.cmc-calc-error' ), 'Enter an APR of 100% or less.' );
		assert.equal( await shown( page, '#results' ), false );
		await page.close();
	} );
}

test( 'A25-013: promo months must be a whole number of 1 or more', async () => {
	for ( const id of [ 'balancetransfer', 'introapr' ] ) {
		const page = await open( id );
		for ( const value of [ '', 0, 2.5 ] ) {
			await page.reload();
			await set( page, 'promoMonths', value );
			assert.match( await text( page, '.cmc-calc-error' ), /whole number of months/, id + ' promoMonths=' + value );
			assert.equal( await shown( page, '#results' ), false, id + ' promoMonths=' + value );
		}
		await page.close();
	}
} );

test( 'A25-013: interest charge checker needs whole days from 1 to 366', async () => {
	const page = await open( 'interestcheck' );
	for ( const value of [ 2.5, 367 ] ) {
		await page.reload();
		await set( page, 'days', value );
		assert.equal( await shown( page, '.cmc-calc-error' ), true, 'days=' + value );
		assert.equal( await shown( page, '#results' ), false, 'days=' + value );
	}
	// M7: a small gap is "close to the estimate", never a verdict that the bill is right.
	await page.reload();
	const answer = await text( page, '#answer' );
	assert.ok( answer.includes( 'Close to the estimate' ) && answer.includes( 'not proof' ), answer );
	await page.close();
} );

test( 'A25-003: intro APR adds the balance transfer fee', async () => {
	const page = await open( 'introapr', 'balance=3000&feePercent=3&promoMonths=18&plannedPayment=150&goToApr=24.99' );
	assert.equal( await text( page, '#stat-required' ), '$171.67' );
	assert.equal( await text( page, '#stat-shortfall' ), '$390.00' );
	await page.close();
} );

test( 'A25-009: principal part of a payment never exceeds the balance', async () => {
	const page = await open( 'interest', 'balance=100&apr=24.99&payment=150' );
	assert.equal( await text( page, '#stat-interest-portion' ), '$2.08' );
	assert.equal( await text( page, '#stat-principal-portion' ), '$100.00' );
	await page.close();
} );

test( 'M9: payoff CSV and schedule rows add up to the payment', async () => {
	const page = await open( 'payoff' );
	await page.evaluate( () => {
		URL.createObjectURL = ( blob ) => { window.__blob = blob; return '#'; };
	} );
	const cents = ( v ) => Math.round( Number( v.replace( /[$,]/g, '' ) ) * 100 );
	for ( const [ balance, apr, payment, charges ] of [ [ 5000, 24.99, 150, 0 ], [ 5000, 22.99, 175, 0 ], [ 3333.33, 19.99, 120, 0 ], [ 5000, 22.99, 175, 50 ] ] ) {
		for ( const [ id, v ] of Object.entries( { balance, apr, payment, charges } ) ) {
			await set( page, id, v );
		}
		await page.click( '#table-actions [data-act=csv]' );
		const csv = ( await page.evaluate( () => window.__blob.text() ) ).split( '\r\n' ).slice( 1 ).map( ( l ) => l.split( ',' ) );
		const shownRows = await page.$$eval( '#schedule-wrap tbody tr', ( trs ) => trs.map( ( tr ) => [ ...tr.cells ].map( ( c ) => c.textContent ) ) );
		assert.equal( csv.length, shownRows.length );
		for ( const row of [ ...csv, ...shownRows ] ) {
			const [ paid, interest, principal ] = row.slice( charges ? 2 : 1 ).map( cents );
			assert.equal( paid, interest + principal, row.join( ' ' ) );
		}
	}
	await page.close();
} );

test( 'A25-014: consolidation verdict shows both monthly payments', async () => {
	const page = await open( 'consolidationvstransfer' );
	assert.equal( await text( page, '#stat-loan-cost' ), '$1,896.52' );
	const answer = await text( page, '#answer' );
	assert.ok( answer.includes( '$457.78/mo' ) && answer.includes( '$274.90/mo' ), answer );
	await page.close();
} );

test( 'A25-014: origination fee taken out of the loan money', async () => {
	const page = await open( 'consolidationvstransfer', 'feeMode=deducted' );
	assert.equal( await text( page, '#stat-loan-payment' ), '$275.01/mo' );
	assert.equal( await text( page, '#stat-loan-cost' ), '$1,900.48' );
	await set( page, 'originationFee', 100 );
	assert.equal( await shown( page, '.cmc-calc-error' ), true );
	await page.close();
} );

test( 'A25-020: interest split and CSV row add up to the payment', async () => {
	const page = await open( 'interest', 'balance=5000&apr=24.99&payment=150' );
	assert.equal( await text( page, '#stat-interest-portion' ), '$104.13' );
	assert.equal( await text( page, '#stat-principal-portion' ), '$45.87' );
	await page.close();
} );

test( 'FIX-010: consolidation needs a balance and whole months', async () => {
	const page = await open( 'consolidationvstransfer' );
	for ( const [ field, value ] of [ [ 'balance', 0 ], [ 'loanTerm', 36.5 ], [ 'promoMonths', 12.5 ] ] ) {
		await page.reload();
		await set( page, field, value );
		assert.equal( await shown( page, '.cmc-calc-error' ), true, field + '=' + value );
		assert.equal( await shown( page, '#results' ), false, field + '=' + value );
	}
	await page.close();
} );

test( 'FIX-009: over-50-year payoffs say so instead of "payment too low"', async () => {
	const big = 'balance=500000&apr=24&payment=10000.01';
	let page = await open( 'payoff', 'mode=time&' + big );
	assert.equal( await text( page, '#stat-date' ), 'More than 50 years' );
	await page.close();
	page = await open( 'payoff', 'mode=time&balance=1000&apr=30&payment=25' );
	assert.equal( await text( page, '#stat-date' ), 'Never at this payment' );
	await page.close();
	page = await open( 'interest', big );
	assert.equal( await text( page, '#stat-months' ), 'More than 50 years' );
	await page.close();
	page = await open( 'extrapayment', big + '&extra=0' );
	assert.equal( await text( page, '#stat-old-payoff' ), 'More than 50 years' );
	await page.close();
	page = await open( 'balancetransfer', 'balance=500000&currentApr=24&payment=10000.01&feePercent=0&promoApr=24&promoMonths=1&goToApr=24' );
	assert.match( await text( page, '#stat-stay-cost' ), /50 years/ );
	await page.close();
	page = await open( 'biweekly', big );
	assert.match( await text( page, '.cmc-calc-error' ), /more than 50 years/ );
	await page.close();
	page = await open( 'fedrate', 'balance=500000&apr=23.75&payment=10000.01&change=0.25' );
	assert.match( await text( page, '.cmc-calc-error' ), /more than 50 years/ );
	await page.close();
	page = await open( 'minpayment', 'balance=100000&apr=23.99&method=percent&percent=2&floor=0' );
	assert.equal( await text( page, '#stat-months' ), 'More than 50 years' );
	await page.close();
} );

test( 'FIX-012: extra payment hides the chart when the base never pays off', async () => {
	const page = await open( 'extrapayment' );
	assert.equal( await shown( page, '#chart-bar' ), true );
	await set( page, 'payment', 50 );
	assert.equal( await shown( page, '#chart-bar' ), false );
	await set( page, 'payment', 150 );
	assert.equal( await shown( page, '#chart-bar' ), true );
	await page.close();
} );

test( 'FIX-013: chart downsampling keeps the final point', async () => {
	const page = await open( 'payoff' );
	const out = await page.evaluate( () => {
		const vals = Array.from( { length: 55 }, ( _, i ) => 55 - i - 1 );
		return window.CMCChart.downsample( vals, 40 );
	} );
	assert.equal( out[0], 54 );
	assert.equal( out[ out.length - 1 ], 0 );
	assert.ok( out.length <= 41 );
	await page.close();
} );

// Edge cases: no result may ever read NaN or Infinity, and the browser
// must not log an error, whatever single input is pushed to an extreme.
async function noBadNumbers( page, label ) {
	const body = await page.$eval( '.cmc-calculator', ( el ) => el.innerText );
	assert.ok( ! /NaN|Infinity|undefined/.test( body ), label + ' shows NaN/Infinity/undefined' );
	assert.deepEqual( page.errors, [], label + ' logged an error' );
}

for ( const id of Object.keys( CALCS ) ) {
	test( id + ': extreme single inputs ($0, $1, 0%, 100%, decimals) never show NaN', async () => {
		const page = await open( id );
		const ids = await page.$$eval( '.cmc-calculator input[type=number]', ( els ) => els.map( ( e ) => e.id ) );
		for ( const field of ids ) {
			for ( const v of [ 0, 1, 100, 19.99 ] ) {
				await page.reload();
				await set( page, field, v );
				await noBadNumbers( page, id + ' ' + field + '=' + v );
			}
		}
		await page.close();
	} );
}

test( 'edge: payment equal to the monthly interest never pays off', async () => {
	const page = await open( 'interest', 'balance=1000&apr=30&payment=25' );
	assert.equal( await text( page, '#stat-months' ), 'Never (payment too low)' );
	await page.close();
} );

test( 'edge: 0% promo and 0% fee balance transfer', async () => {
	const page = await open( 'balancetransfer', 'balance=6000&currentApr=24.99&payment=300&feePercent=0&promoApr=0&promoMonths=20&goToApr=24.99' );
	assert.equal( await text( page, '#stat-fee' ), '$0.00' );
	assert.equal( await text( page, '#stat-transfer-cost' ), '$0.00' );
	await noBadNumbers( page, 'bt 0/0' );
	await page.close();
} );

test( 'edge: snowball/avalanche with equal APRs and equal balances, minimum above balance', async () => {
	const page = await open( 'multidebt', 'name-0=A&balance-0=2000&apr-0=20&minpay-0=50&name-1=B&balance-1=2000&apr-1=20&minpay-1=50&name-2=C&balance-2=30&apr-2=20&minpay-2=80&extra=100' );
	assert.equal( await text( page, '#stat-snow-interest' ), await text( page, '#stat-aval-interest' ) );
	await noBadNumbers( page, 'multi equal' );
	await page.close();
} );

test( 'edge: $0 credit limit and utilization above 100%', async () => {
	const page = await open( 'utilization', 'uname-0=A&ubal-0=1500&ulimit-0=1000&uname-1=B&ubal-1=200&ulimit-1=0' );
	assert.equal( await text( page, '#stat-overall' ), '150.0%' );
	assert.match( await page.$eval( '#table-wrap', ( e ) => e.textContent ), /Enter a credit limit/ );
	await set( page, 'ulimit-0', 0 );
	assert.equal( await shown( page, '.cmc-calc-error' ), true );
	await page.close();
} );

test( 'edge: minimum payment floor applies and never exceeds the payoff amount', async () => {
	const page = await open( 'minpayment', 'balance=20&apr=24&method=percent&percent=2&floor=25' );
	assert.equal( await text( page, '#stat-min' ), '$20.40' );
	await page.close();
} );

test( 'FIX-023: headline result is a polite live region and errors are alerts', async () => {
	for ( const id of Object.keys( CALCS ) ) {
		const page = await open( id );
		assert.equal( await page.locator( '[aria-live="polite"]' ).count(), 1, id + ' live regions' );
		assert.equal( await page.getAttribute( '.cmc-calc-error', 'role' ), 'alert', id );
		await page.close();
	}
} );

test( 'FIX-024: every drawn chart has a text alternative', async () => {
	for ( const id of Object.keys( CALCS ) ) {
		const page = await open( id );
		const charts = await page.$$eval( 'canvas', ( els ) => els.filter( ( c ) => c.offsetParent ).map( ( c ) => [ c.getAttribute( 'role' ), c.getAttribute( 'aria-label' ) ] ) );
		for ( const [ role, label ] of charts ) {
			assert.equal( role, 'img', id );
			assert.ok( label && label.length > 10 && ! /NaN|undefined/.test( label ), id + ': ' + label );
		}
		await page.close();
	}
	const page = await open( 'payoff', 'mode=time&balance=5000&apr=22.99&payment=175' );
	assert.equal( await page.getAttribute( '#chart-line', 'aria-label' ), 'Line chart of the balance: $5,000 at now, falling to $0 at month 42.' );
	await page.close();
} );

test( 'FIX-027: adding cards does not multiply calculations per keystroke', async () => {
	for ( const [ id, add, field ] of [ [ 'multidebt', '#add-card', 'balance-0' ], [ 'utilization', '#add-util-card', 'ubal-0' ] ] ) {
		const page = await open( id );
		for ( let i = 0; i < 3; i++ ) {
			await page.click( add );
		}
		// Count result re-renders after one edit.
		await page.evaluate( () => {
			window.__renders = 0;
			new MutationObserver( () => { window.__renders++; } ).observe( document.querySelector( '#results .cmc-stat-value' ), { childList: true, characterData: true, subtree: true } );
		} );
		await set( page, field, 1234 );
		assert.equal( await page.evaluate( () => window.__renders ), 1, id );
		await page.close();
	}
} );

test( 'FIX-035: minimum payment shows what keeping the first minimum saves', async () => {
	const page = await open( 'minpayment', 'balance=5000&apr=22.15&issuer=chase&method=percent_plus_interest&percent=0&floor=40' );
	assert.equal( await text( page, '#stat-min' ), '$142.29' );
	assert.equal( await text( page, '#stat-fixed-months' ), '4 years, 10 months' );
	assert.equal( await text( page, '#stat-fixed-interest' ), '$3,136.67' );
	assert.match( await text( page, '#fixedbox' ), /Keep paying \$142\.29.*126 months sooner/ );
	assert.deepEqual( page.errors, [] );
	await page.close();
} );

test( 'FIX-036: payoff with new monthly charges', async () => {
	const page = await open( 'payoff', 'mode=time&balance=5000&apr=22.99&payment=175&charges=50' );
	assert.equal( await text( page, '#stat-months' ), '6 years, 6 months' );
	assert.match( await text( page, '#answer' ), /plus \$50\.00 of new charges each month/ );
	assert.match( await page.locator( '#schedule-wrap th' ).allTextContents().then( ( t ) => t.join( '|' ) ), /New charges/ );
	// The deadline payment still clears the balance on time with charges.
	await set( page, 'mode', 'goal' );
	await set( page, 'months', 24 );
	assert.equal( await text( page, '#stat-months' ), '2 years' );
	// Charges larger than the payment can cover: never.
	await set( page, 'mode', 'time' );
	await set( page, 'charges', 100 );
	assert.equal( await text( page, '#stat-date' ), 'Never at this payment' );
	await set( page, 'charges', -5 );
	assert.equal( await shown( page, '.cmc-calc-error' ), true );
	assert.deepEqual( page.errors, [] );
	await page.close();
} );

test( 'FIX-040: snowball/avalanche with shrinking minimums', async () => {
	const page = await open( 'multidebt' );
	assert.equal( await shown( page, '#minfloor' ), false );
	assert.equal( await text( page, '#stat-aval-months' ), '2 years, 4 months' );
	await set( page, 'minmode', 'shrink' );
	assert.equal( await shown( page, '#minfloor' ), true );
	assert.equal( await text( page, '#stat-snow-interest' ), '$3,096.41' );
	assert.equal( await text( page, '#stat-aval-months' ), '2 years, 11 months' );
	assert.match( await text( page, '#answer' ), /shrinks as its balance falls/ );
	// The mode survives a shared link.
	await page.click( '.cmc-share-bar button' );
	await page.waitForFunction( () => window.__copied );
	const again = await open( 'multidebt', '#' + ( await page.evaluate( () => window.__copied ) ).split( '#' )[1] );
	assert.deepEqual( await statTexts( again ), await statTexts( page ) );
	assert.deepEqual( page.errors, [] );
	await page.close();
	await again.close();
} );

test( 'FIX-043: deferred interest page example $2,000 / 12 months / 29.99% / $150', async () => {
	const page = await open( 'deferred' );
	assert.equal( await text( page, '#stat-required' ), '$166.67' );
	assert.equal( await text( page, '#stat-left' ), '$200.00' );
	assert.equal( await text( page, '#stat-deferred' ), '$352.38' );
	assert.equal( await text( page, '#stat-total' ), '$386.84' );
	await page.close();
} );

test( 'FIX-043: deferred interest is waived when the purchase is paid in time', async () => {
	const page = await open( 'deferred', 'balance=2000&promoMonths=12&apr=29.99&payment=166.67' );
	assert.equal( await text( page, '#stat-left' ), '$0.00 — paid in full' );
	assert.equal( await text( page, '#stat-deferred' ), '$0.00 ($324.89 waived)' );
	assert.equal( await text( page, '#stat-total' ), '$0.00' );
	await set( page, 'payment', 100 );
	assert.equal( await text( page, '#stat-deferred' ), '$434.86' );
	assert.equal( await text( page, '#stat-total' ), '$695.14' );
	await page.close();
} );

test( 'FIX-043: deferred interest needs a whole number of promo months', async () => {
	const page = await open( 'deferred' );
	for ( const v of [ 0, 12.5, 121 ] ) {
		await set( page, 'promoMonths', v );
		assert.equal( await shown( page, '.cmc-calc-error' ), true, 'promoMonths=' + v );
		assert.equal( await shown( page, '#results' ), false, 'promoMonths=' + v );
	}
	await page.close();
} );

// 24 Dec 2026 audit check (H1-H4).
const money = ( t ) => Number( t.replace( /[^0-9.]/g, '' ) );

test( 'H1: transfer payment clears the balance within the promo at any promo APR', async () => {
	const page = await open( 'consolidationvstransfer' );
	for ( const [ apr, payment ] of [ [ 0, 457.78 ], [ 5, 476.12 ], [ 10, 494.88 ], [ 20, 533.65 ], [ 30, 574.09 ] ] ) {
		await set( page, 'promoApr', apr );
		// Independent month-by-month check at the displayed payment.
		let owed = 8240, paid = 0;
		for ( let m = 0; m < 18; m++ ) {
			owed *= 1 + apr / 1200;
			const p = Math.min( payment, owed );
			owed -= p;
			paid += p;
		}
		assert.ok( owed < 0.005, apr + '%: ' + owed + ' left' );
		assert.ok( ( await text( page, '#answer' ) ).includes( '$' + payment.toFixed( 2 ) + '/mo' ), apr + '%: ' + await text( page, '#answer' ) );
		assert.ok( Math.abs( money( await text( page, '#stat-transfer-cost' ) ) - ( paid - 8000 ) ) < 0.011, apr + '% cost' );
	}
	await page.close();
} );

test( 'H1: a high promo APR over a long promo still pays off, and the go-to APR shows at a lower payment', async () => {
	let page = await open( 'consolidationvstransfer', 'promoApr=30&promoMonths=60' );
	assert.match( await text( page, '#stat-transfer-cost' ), /^\$/ );
	assert.ok( ( await text( page, '#answer' ) ).includes( '$266.60/mo' ), await text( page, '#answer' ) );
	await page.close();
	page = await open( 'consolidationvstransfer' );
	assert.match( await text( page, '#answer' ), /only the loan's \$274\.90\/mo on the transfer card.*24\.99% APR/ );
	await page.close();
} );

test( 'H2: loan rate is labelled as an interest rate; APR with no fee gives the same payment', async () => {
	const page = await open( 'consolidationvstransfer', 'loanApr=14.3801&originationFee=0' );
	assert.equal( await text( page, 'label[for=loanApr]' ), 'Annual loan interest rate (%)' );
	assert.ok( Math.abs( money( ( await text( page, '#stat-loan-payment' ) ).replace( '/mo', '' ) ) - 274.90 ) < 0.02 );
	await set( page, 'loanApr', 0 );
	await set( page, 'originationFee', 5 );
	assert.equal( await text( page, '#stat-loan-cost' ), '$400.00' );
	await page.close();
} );

test( 'H4: intro APR keeps the planned payment and a higher one apart', async () => {
	const page = await open( 'introapr', 'balance=3000&promoMonths=12&plannedPayment=20&goToApr=24.99' );
	assert.equal( await text( page, '#stat-postpromo-interest' ), 'Never paid off at $20.00/mo' );
	assert.match( await text( page, '#answer' ), /\$57\.48 a month.*never go down.*higher payment instead: \$58\.48\/month/ );
	await set( page, 'plannedPayment', 0 );
	assert.equal( await text( page, '#stat-postpromo-interest' ), 'Never paid off at $0.00/mo' );
	// $1 left at the deadline, and a 0% go-to APR.
	await set( page, 'balance', 1201 );
	await set( page, 'plannedPayment', 100 );
	assert.equal( await text( page, '#stat-shortfall' ), '$1.00' );
	assert.equal( await text( page, '#stat-postpromo-interest' ), '$0.02' );
	assert.ok( ! ( await text( page, '#answer' ) ).includes( 'never go down' ) );
	await set( page, 'goToApr', 0 );
	assert.equal( await text( page, '#stat-postpromo-interest' ), '$0.00' );
	await page.close();
} );

test( 'H4: deferred interest keeps the planned payment and a higher one apart', async () => {
	const page = await open( 'deferred', 'balance=2000&promoMonths=12&apr=29.99&payment=20' );
	assert.equal( await text( page, '#stat-total' ), 'Never paid off at $20.00/mo' );
	assert.match( await text( page, '#answer' ), /never go down.*higher payment instead: \$59\.16\/month/ );
	await set( page, 'payment', 150 );
	assert.equal( await text( page, '#stat-total' ), '$386.84' );
	assert.ok( ! ( await text( page, '#answer' ) ).includes( 'never go down' ) );
	await page.close();
} );

test( 'H3: old "?" share links and new "#" links give the same results', async () => {
	for ( const [ id, q ] of [
		[ 'payoff', 'mode=time&balance=6400&apr=21.5&payment=210' ],
		[ 'multidebt', 'name-0=A+card&balance-0=900&apr-0=18&minpay-0=30&name-5=B&balance-5=2500&apr-5=25&minpay-5=70&extra=50' ],
		[ 'utilization', 'uname-3=X&ubal-3=700&ulimit-3=1000' ],
	] ) {
		const a = await open( id, q ), b = await open( id, '#' + q );
		assert.deepEqual( await statTexts( b ), await statTexts( a ), id );
		await a.close();
		await b.close();
	}
} );

test( 'H3: opening another "#" link in the same tab loads its values', async () => {
	const page = await open( 'payoff', '#balance=1000' );
	assert.equal( await page.inputValue( '#balance' ), '1000' );
	await Promise.all( [ page.waitForEvent( 'load' ), page.evaluate( () => { location.hash = 'balance=2000'; } ) ] );
	assert.equal( await page.inputValue( '#balance' ), '2000' );
	await page.close();
} );
