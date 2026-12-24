/**
 * Homepage mini calculator: this month's interest, payoff time and total
 * interest. The form and its default results are printed by front-page.php
 * (cmc_mini_estimate() in inc/helpers.php does the same math), so this only
 * reacts to changes. The "See the full breakdown" link carries the inputs
 * after "#", like the share links, so they never reach the server or
 * Google Analytics.
 */
(function () {
	'use strict';
	var root = document.getElementById( 'cmc-mini-calc' );
	if ( ! root ) { return; }

	var F = window.CMCFinance, UI = window.CMCUI;
	var FIELDS = [ 'mini-balance', 'mini-apr', 'mini-payment' ];
	var err = root.querySelector( '#mini-err' );
	var link = root.querySelector( '#mini-full' );
	var base = link.getAttribute( 'href' );

	function show( interest, months, total ) {
		root.querySelector( '#mini-interest' ).textContent = interest;
		root.querySelector( '#mini-months' ).textContent = months;
		root.querySelector( '#mini-total' ).textContent = total;
	}

	function fail( msg ) {
		err.textContent = msg;
		err.style.display = 'block';
		show( '—', '—', '—' );
		link.setAttribute( 'href', base );
	}

	function calc() {
		var balance = UI.num( root, 'mini-balance' );
		var apr = UI.num( root, 'mini-apr' );
		var payment = UI.num( root, 'mini-payment' );

		if ( UI.hasNegative( root, FIELDS ) ) { return fail( UI.NEGATIVE_MSG ); }
		if ( UI.aprTooHigh( root, [ 'mini-apr' ] ) ) { return fail( UI.APR_MAX_MSG ); }
		if ( balance <= 0 || payment <= 0 ) { return fail( 'Enter a balance and a monthly payment greater than 0.' ); }
		err.style.display = 'none';

		var interest = Math.round( balance * F.monthlyRate( apr ) * 100 ) / 100;
		var result = F.amortize( { balance: balance, apr: apr, payment: payment } );
		show(
			F.currency( Math.min( interest, payment ) ),
			result.neverPaysOff ? F.neverText( result ) : F.monthsToYearsMonths( result.months ),
			result.neverPaysOff ? '—' : F.currency( result.totalInterest )
		);
		link.setAttribute( 'href', base + '#' + new URLSearchParams( { balance: balance, apr: apr, payment: payment } ).toString() );
	}

	UI.onAnyChange( root, 'input', calc );
	calc();
}());
