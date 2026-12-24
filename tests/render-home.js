// The homepage as HTML, from the real template (needs the php command, which
// GitHub's Ubuntu runners include).
'use strict';
const { execFileSync } = require( 'node:child_process' );
const path = require( 'node:path' );
module.exports = () => execFileSync( 'php', [ path.join( __dirname, 'render-home.php' ) ], { encoding: 'utf8' } );
