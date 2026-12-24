// Layout budget (audit FIX-045): every calculator, at desktop, tablet and
// phone widths, must not push the page content below it down when it
// renders (lab CLS < 0.1). The harness copies the calculator page's layout
// (theme style.css, .cmc-layout grid, sidebar, guide text after the mount)
// and loads the calculator scripts only after the first paint, the worst
// case for a slow phone, so a missing or too-small reserved height in
// style.css fails here before it reaches the live site.
'use strict';
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const os = require( 'node:os' );
const path = require( 'node:path' );
const { pathToFileURL } = require( 'node:url' );
const { chromium } = require( 'playwright' );

const THEME = path.join( __dirname, '..', '..', 'theme', 'calcmycard' );
const JS = path.join( THEME, 'assets', 'js' );
const CLS_BUDGET = 0.1;
const VIEWPORTS = {
	desktop: { width: 1280, height: 800 },
	tablet: { width: 800, height: 1000 },
	phone: { width: 390, height: 844 },
};

// calc_id -> script, read from the theme's own calculator list so a new
// calculator is covered without editing this file.
const data = fs.readFileSync( path.join( THEME, 'inc', 'data-calculators.php' ), 'utf8' );
const CALCS = {};
for ( const m of data.matchAll( /'calc_id'\s*=>\s*'([^']+)',\s*'js'\s*=>\s*'([^']+)'/g ) ) {
	CALCS[ m[1] ] = m[2];
}

const href = ( f ) => pathToFileURL( f ).href;
const filler = '<h2>How the calculator works</h2>' + '<p>Text that sits under the calculator on the real page. '.repeat( 6 ) + '</p>';
const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cmc-layout-' ) );
const harness = {};
for ( const [ id, file ] of Object.entries( CALCS ) ) {
	const scripts = [ 'finance-math.js', 'chart-helper.js', 'ui-helper.js', 'calculators/' + file ].map( ( f ) => href( path.join( JS, f ) ) );
	const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
		'<title>' + id + '</title><link rel="stylesheet" href="' + href( path.join( THEME, 'style.css' ) ) + '"></head><body>' +
		'<main id="cmc-main"><div class="cmc-container cmc-layout"><div class="cmc-main-col">' +
		'<div id="cmc-calc-' + id + '" class="cmc-calculator" data-calc="' + id + '"></div>' +
		'<div class="cmc-content-narrow cmc-calc-guide" id="below">' + filler.repeat( 3 ) + '</div>' +
		'</div><aside class="cmc-sidebar"><div class="cmc-ad-slot">Sidebar</div></aside></div></main>' +
		'<script>window.__cls = 0; new PerformanceObserver( ( l ) => { for ( const e of l.getEntries() ) { if ( ! e.hadRecentInput ) { window.__cls += e.value; } } } ).observe( { type: "layout-shift", buffered: true } );' +
		'const S = ' + JSON.stringify( scripts ) + ';' +
		'function next( i ) { if ( i === S.length ) { window.__rendered = true; return; } const s = document.createElement( "script" ); s.src = S[ i ]; s.onload = () => next( i + 1 ); document.body.appendChild( s ); }' +
		'requestAnimationFrame( () => requestAnimationFrame( () => setTimeout( () => next( 0 ), 50 ) ) );</script>' +
		'</body></html>';
	const p = path.join( dir, id + '.html' );
	fs.writeFileSync( p, html );
	harness[ id ] = href( p );
}

let browser;
test.before( async () => {
	browser = await chromium.launch( process.env.CMC_CHROMIUM ? { executablePath: process.env.CMC_CHROMIUM } : {} );
} );
test.after( async () => {
	await browser.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'layout: the calculator list is read from data-calculators.php', () => {
	assert.ok( Object.keys( CALCS ).length >= 16, 'found ' + Object.keys( CALCS ).length + ' calculators' );
} );

for ( const id of Object.keys( CALCS ) ) {
	test( 'FIX-045: ' + id + ' renders with lab CLS under ' + CLS_BUDGET + ' at every width', async () => {
		const results = [];
		for ( const [ name, viewport ] of Object.entries( VIEWPORTS ) ) {
			const page = await browser.newPage( { viewport } );
			await page.goto( harness[ id ] );
			await page.waitForFunction( () => window.__rendered && document.querySelector( '.cmc-stat-value' ) );
			await page.waitForTimeout( 300 );
			const cls = await page.evaluate( () => window.__cls );
			results.push( name + ' ' + cls.toFixed( 3 ) );
			await page.close();
			assert.ok( cls < CLS_BUDGET, id + ' at ' + name + ' (' + viewport.width + 'px): CLS ' + cls.toFixed( 3 ) + ' (reserve its height in style.css, "Reserved calculator height")' );
		}
	} );
}

// A25-017 (WCAG 2.2 2.5.8): stand-alone links in breadcrumbs, nav, cards,
// sources, list items and the footer give at least 24px of hit area.
test( 'A25-017: stand-alone links are at least 24px tall', async () => {
	const html = '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="' + href( path.join( THEME, 'style.css' ) ) + '"></head><body>' +
		'<header class="cmc-site-header"><nav class="cmc-primary-nav"><ul class="menu"><li><a href="#">Calculators</a></li><li><a href="#">Guides</a></li></ul></nav></header>' +
		'<main id="cmc-main"><div class="cmc-page-hero"><div class="cmc-container"><nav class="cmc-breadcrumbs"><a href="#">Home</a> &rsaquo; <a href="#">Calculators</a> &rsaquo; <span>Page</span></nav></div></div>' +
		'<div class="cmc-container"><ul><li><a href="#">List link</a></li><li><strong><a href="#">Bold list link</a></strong></li></ul>' +
		'<div class="cmc-related-card"><h3>All Calculators</h3><a href="#">Browse all calculators</a></div>' +
		'<div class="cmc-hub-grid"><div class="cmc-hub-card"><h2><a href="#">Hub card</a></h2><a class="cmc-hub-cta" href="#">Open</a></div></div>' +
		'<section class="cmc-sources"><ol><li><a href="#">Source one</a></li><li><a href="#">Source two</a></li></ol></section>' +
		'<div class="cmc-author-box"><div><h3><a href="#">Ali Ahmad</a></h3></div></div></div></main>' +
		'<footer class="cmc-site-footer"><div class="cmc-footer-grid"><div><h3>Company</h3><ul><li><a href="#">About</a></li><li><a href="#">Terms of Use</a></li></ul></div></div>' +
		'<div class="cmc-footer-bottom"><span>Built by <a href="#">Ali Ahmad</a>.</span></div></footer></body></html>';
	const p = path.join( dir, 'targets.html' );
	fs.writeFileSync( p, html );
	for ( const viewport of [ VIEWPORTS.desktop, VIEWPORTS.phone ] ) {
		const page = await browser.newPage( { viewport } );
		await page.goto( href( p ) );
		const small = await page.evaluate( () => [ ...document.querySelectorAll( 'a' ) ]
			.filter( ( a ) => a.getClientRects().length && a.getBoundingClientRect().height < 24 )
			.map( ( a ) => a.textContent + ' ' + a.getBoundingClientRect().height.toFixed( 1 ) + 'px' ) );
		await page.close();
		assert.deepEqual( small, [], 'links under 24px at ' + viewport.width + 'px (see "Link target size" in style.css)' );
	}
} );

// N5 (WCAG 1.4.1, 2.1.1): links in running text are underlined, buttons are
// not, and tables that scroll get a tab stop while tables that fit don't.
test( 'N5: text links are underlined and scrolling tables take keyboard focus', async () => {
	const guide = fs.readFileSync( path.join( THEME, 'content/articles/credit-card-interest-calculator-excel-template.html' ), 'utf8' );
	const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="' + href( path.join( THEME, 'style.css' ) ) + '"></head><body>' +
		'<main id="cmc-main"><div class="cmc-container cmc-layout"><div class="cmc-main-col"><div class="cmc-calculator" id="calc"></div><div class="cmc-content-narrow">' + guide +
		'<div class="cmc-example-wrap" id="small"><table style="min-width:0"><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div></div></div></div></main>' +
		'<script src="' + href( path.join( JS, 'main.js' ) ) + '"></script></body></html>';
	const p = path.join( dir, 'links.html' );
	fs.writeFileSync( p, html );
	const page = await browser.newPage( { viewport: VIEWPORTS.phone } );
	await page.goto( href( p ) );
	const line = ( sel ) => page.$$eval( sel, ( els ) => [ ...new Set( els.map( ( a ) => getComputedStyle( a ).textDecorationLine ) ) ] );
	assert.deepEqual( await line( 'p a:not(.cmc-btn)' ), [ 'underline' ] );
	assert.deepEqual( await line( 'a.cmc-btn' ), [ 'none' ] );
	const wide = page.locator( '.cmc-example-wrap' ).first();
	assert.equal( await wide.getAttribute( 'tabindex' ), '0' );
	assert.match( await wide.getAttribute( 'aria-label' ), /Formula/ );
	assert.equal( await page.locator( '#small' ).getAttribute( 'tabindex' ), null );
	// A schedule a calculator draws later is picked up too.
	await page.evaluate( () => { document.getElementById( 'calc' ).innerHTML = '<div class="cmc-table-wrap"><table><thead><tr><th>Month</th></tr></thead><tbody>' + '<tr><td>1</td></tr>'.repeat( 60 ) + '</tbody></table></div>'; } );
	await page.waitForSelector( '.cmc-table-wrap[tabindex="0"]' );
	assert.ok( await page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ), 'the guide fits a phone' );
	// Text keeps a gap from both screen edges, in the grid and in templates
	// that set their own container padding.
	const gap = await page.evaluate( () => { const r = document.querySelector( '.cmc-content-narrow > p' ).getBoundingClientRect(); return [ r.left, innerWidth - r.right ]; } );
	assert.deepEqual( gap, [ 20, 20 ] );
	for ( const f of fs.readdirSync( THEME ).filter( ( n ) => n.endsWith( '.php' ) ) ) {
		assert.ok( ! /class="cmc-container[^>]*padding:/.test( fs.readFileSync( path.join( THEME, f ), 'utf8' ) ), f + ': use padding-block on .cmc-container' );
	}
	await page.close();
} );
