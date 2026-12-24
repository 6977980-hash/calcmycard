// Homepage mini calculator, run in a real browser on the real template.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { pathToFileURL } = require( 'node:url' );
const { chromium } = require( 'playwright' );

const JS = path.join( __dirname, '..', '..', 'theme', 'calcmycard', 'assets', 'js' );
const html = require( '../render-home.js' )();
const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cmc-home-' ) );
const write = ( name, body ) => {
	fs.writeFileSync( path.join( dir, name ), body );
	return pathToFileURL( path.join( dir, name ) ).href;
};
const home = write( 'home.html', html );
const tool = write( 'tool.html', '<!doctype html><meta charset="utf-8"><div id="cmc-calc-interest" class="cmc-calculator"></div>' +
	[ 'finance-math', 'chart-helper', 'ui-helper', 'calculators/calc-interest' ].map( ( f ) => '<script src="' + pathToFileURL( path.join( JS, f + '.js' ) ).href + '"></script>' ).join( '' ) );

const TOOL_URL = 'https://calcmycard.com/calculators/credit-card-interest-calculator/';
const text = ( page, id ) => page.locator( '#' + id ).textContent();
const results = async ( page ) => [ await text( page, 'mini-interest' ), await text( page, 'mini-months' ), await text( page, 'mini-total' ) ];
const link = ( page ) => page.locator( '#mini-full' ).getAttribute( 'href' );
async function enter( page, values ) {
	for ( const [ id, v ] of Object.entries( values ) ) {
		await page.fill( '#mini-' + id, String( v ) );
	}
	await page.waitForTimeout( 250 );
}

let browser;
test.before( async () => {
	browser = await chromium.launch( process.env.CMC_CHROMIUM ? { executablePath: process.env.CMC_CHROMIUM } : {} );
} );
test.after( async () => {
	await browser.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'mini calculator: same results as the full tool, and the link carries inputs only after "#"', async () => {
	const page = await browser.newPage();
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( e.message ) );
	await page.goto( home );
	const full = await browser.newPage();
	for ( const values of [ null, { balance: 5000, apr: 24, payment: 150 }, { balance: 1234.56, apr: 0, payment: 100 }, { balance: 50, apr: 29.99, payment: 500 } ] ) {
		if ( values ) { await enter( page, values ); }
		const href = await link( page );
		assert.ok( href.startsWith( TOOL_URL + '#balance=' ) && ! href.includes( '?' ), href );
		await full.goto( 'about:blank' );
		await full.goto( tool + href.slice( TOOL_URL.length ) );
		assert.deepEqual( await results( page ), [ await text( full, 'stat-interest-portion' ), await text( full, 'stat-months' ), await text( full, 'stat-total-interest' ) ] );
	}
	assert.deepEqual( errors, [] );

	// The results printed by PHP are the ones JavaScript shows on load.
	const noJs = await browser.newContext( { javaScriptEnabled: false } );
	const plain = await noJs.newPage();
	await plain.goto( home );
	await page.goto( home );
	assert.deepEqual( await results( plain ), await results( page ) );
	await noJs.close();
} );

test( 'mini calculator: bad inputs show an error, and a low payment never pays off', async () => {
	const page = await browser.newPage();
	await page.goto( home );
	const good = { balance: 5000, apr: 24, payment: 150 };
	for ( const bad of [ { balance: '' }, { balance: -5 }, { apr: -1 }, { apr: 101 }, { payment: 0 } ] ) {
		await enter( page, { ...good, ...bad } );
		assert.ok( await page.locator( '#mini-err' ).isVisible(), JSON.stringify( bad ) );
		assert.deepEqual( await results( page ), [ '—', '—', '—' ] );
		assert.equal( await link( page ), TOOL_URL );
	}
	await enter( page, { ...good, payment: 100 } );
	assert.ok( ! await page.locator( '#mini-err' ).isVisible() );
	assert.deepEqual( await results( page ), [ '$100.00', 'Never (payment too low)', '—' ] );
} );

test( 'homepage: no layout shift or sideways scroll at desktop, tablet and phone widths', async () => {
	for ( const viewport of [ { width: 1280, height: 800 }, { width: 800, height: 1000 }, { width: 390, height: 844 }, { width: 320, height: 640 } ] ) {
		const page = await browser.newPage( { viewport } );
		await page.goto( home );
		await page.waitForTimeout( 300 );
		const got = await page.evaluate( () => new Promise( ( done ) => {
			let cls = 0;
			new PerformanceObserver( ( l ) => l.getEntries().forEach( ( e ) => { cls += e.value; } ) ).observe( { type: 'layout-shift', buffered: true } );
			setTimeout( () => done( { cls, wide: document.documentElement.scrollWidth - innerWidth } ), 100 );
		} ) );
		await page.close();
		assert.ok( got.cls < 0.1, viewport.width + 'px: CLS ' + got.cls );
		assert.ok( got.wide <= 0, viewport.width + 'px: ' + got.wide + 'px too wide' );
	}
} );
