// Compares two copies of a page the way a visitor or search engine would:
// title, description, robots, canonical, structured data, visible text,
// links, and the theme version of its scripts and styles. Cache comments,
// nonces and other per-request noise are ignored. Returns the names of the
// parts that differ (empty = same content).
'use strict';
const first = ( html, re ) => ( html.match( re ) || [ '', '' ] )[1].trim();
const text = ( html ) => html
	.replace( /<!--[\s\S]*?-->/g, ' ' )
	.replace( /<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ' )
	.replace( /<[^>]+>/g, ' ' )
	.replace( /\s+/g, ' ' )
	.trim();
const all = ( html, re ) => [ ...html.matchAll( re ) ].map( ( m ) => m[1] ).join( '\n' );

const PARTS = {
	title: ( h ) => first( h, /<title>([^<]*)/i ),
	description: ( h ) => first( h, /<meta\s+name=["']description["']\s+content="([^"]*)"/i ),
	robots: ( h ) => first( h, /<meta\s+name=["']robots["']\s+content=["']([^"']*)/i ),
	canonical: ( h ) => first( h, /<link\s+rel=["']canonical["']\s+href=["']([^"']+)/i ),
	schema: ( h ) => all( h, /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi ),
	text: ( h ) => text( h.slice( Math.max( 0, h.search( /<body/i ) ) ) ),
	// The fresh copy is fetched with ?monitor=..., which must not count.
	links: ( h ) => all( h, /<a\s[^>]*href=["']([^"']+)/gi ).replace( /[?&]monitor=\d+/g, '' ),
	'theme version': ( h ) => all( h, /themes\/calcmycard\/[^"']+[?&]ver=([\d.]+)/g ),
};

module.exports = ( a, b ) => Object.keys( PARTS ).filter( ( name ) => PARTS[ name ]( a ) !== PARTS[ name ]( b ) );
