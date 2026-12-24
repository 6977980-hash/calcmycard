/**
 * Credit Card Minimum Payment Calculator — estimates this month's minimum
 * payment, then simulates the full "minimum payments only" scenario so
 * users see the real long-term cost.
 */
(function () {
	'use strict';
	var root = document.getElementById( 'cmc-calc-minpayment' );
	if ( ! root ) { return; }

	var F = window.CMCFinance, UI = window.CMCUI, C = window.CMCChart;

	// Standard formulas from each issuer's published cardmember agreement
	// (most common consumer cards; late fees and past-due amounts left out).
	// Keep in sync with the issuer table in content/calculators/minimum-payment-calculator.html.
	var ISSUERS = {
		chase:      { label: 'Chase',            method: 'percent_plus_interest', percent: 0, floor: 40, plusPercent: 1, plusFixed: 0 },
		citi:       { label: 'Citi',             method: 'percent_plus_interest', percent: 0, floor: 41, plusPercent: 1, plusFixed: 0, roundPercent: true },
		capitalone: { label: 'Capital One',      method: 'percent_plus_interest', percent: 0, floor: 25, plusPercent: 1, plusFixed: 0 },
		discover:   { label: 'Discover',         method: 'percent_plus_interest', percent: 2, floor: 35, plusPercent: 0, plusFixed: 20, roundUp: true },
		amex:       { label: 'American Express', method: 'percent_plus_interest', percent: 2, floor: 40, plusPercent: 1, plusFixed: 0 },
	};
	var plusPercent = 1, plusFixed = 0, roundPercent = false, roundUp = false;

	root.innerHTML =
		UI.formGrid( [
			UI.field( { id: 'balance', label: 'Current balance', value: 3500, min: 0, step: '0.01' } ),
			UI.field( { id: 'apr', label: 'Interest rate (APR %)', value: 23.99, min: 0, step: '0.01' } ),
			UI.field( { id: 'issuer', label: 'Card issuer formula', type: 'select', value: 'custom', options: [
				{ value: 'custom', label: 'Custom (set the formula below)' },
				{ value: 'chase', label: 'Chase' },
				{ value: 'citi', label: 'Citi' },
				{ value: 'discover', label: 'Discover' },
				{ value: 'capitalone', label: 'Capital One' },
				{ value: 'amex', label: 'American Express' },
			], hint: 'Fills in that issuer\'s standard formula; your card\'s agreement is the final word' } ),
			UI.field( { id: 'method', label: 'Minimum payment formula', type: 'select', value: 'percent_plus_interest', options: [
				{ value: 'percent_plus_interest', label: 'Interest + 1% of balance, or the % below if higher' },
				{ value: 'percent', label: 'Flat % of balance only' },
			] } ),
			UI.field( { id: 'percent', label: 'Minimum payment %', value: 2, min: 0, step: '0.1', hint: 'Varies by card; check your cardholder agreement' } ),
			UI.field( { id: 'floor', label: 'Minimum payment floor ($)', value: 25, min: 0, step: '1' } ),
		] ) +
		UI.errorBox( 'err' ) +
		'<div class="cmc-results is-visible" id="results">' +
			UI.statsRow( [
				{ id: 'stat-min', label: "This month's minimum payment", value: '', highlight: true },
				{ id: 'stat-months', label: 'Time to pay off (minimum only)', value: '' },
				{ id: 'stat-interest', label: 'Total interest (minimum only)', value: '' },
				{ id: 'stat-total', label: 'Total paid (minimum only)', value: '' },
				{ id: 'stat-fixed-months', label: "Time if you keep paying this month's minimum", value: '' },
				{ id: 'stat-fixed-interest', label: "Interest if you keep paying this month's minimum", value: '' },
			] ) +
			'<div class="cmc-answer-box" id="fixedbox"></div>' +
			'<div class="cmc-answer-box" id="warnbox"></div>' +
			'<div class="cmc-chart-wrap"><canvas id="chart-line" height="220"></canvas></div>' +
		'</div>';

	// The "interest + X" part of the formula (1% of balance, or Discover's
	// $20) and the issuer's rounding (Citi, Discover) aren't visible fields,
	// so they always follow the issuer field.
	function syncIssuerFormula() {
		var preset = ISSUERS[ root.querySelector( '#issuer' ).value ];
		plusPercent = preset ? preset.plusPercent : 1;
		plusFixed = preset ? preset.plusFixed : 0;
		roundPercent = !! ( preset && preset.roundPercent );
		roundUp = !! ( preset && preset.roundUp );
		return preset;
	}

	function applyIssuer() {
		var preset = syncIssuerFormula();
		if ( ! preset ) {
			return;
		}
		root.querySelector( '#method' ).value = preset.method;
		root.querySelector( '#percent' ).value = preset.percent;
		root.querySelector( '#floor' ).value = preset.floor;
	}

	// A shared link (?issuer=discover&...) prefills the select without a
	// change event, so read the issuer's formula once on load too.
	syncIssuerFormula();

	root.querySelector( '#issuer' ).addEventListener( 'change', applyIssuer );
	[ 'method', 'percent', 'floor' ].forEach( function ( id ) {
		// Editing the formula by hand means it's no longer the issuer's.
		root.querySelector( '#' + id ).addEventListener( 'input', function () {
			root.querySelector( '#issuer' ).value = 'custom';
			syncIssuerFormula();
		} );
	} );

	function calc() {
		var balance = UI.num( root, 'balance' );
		var apr = UI.num( root, 'apr' );
		var method = root.querySelector( '#method' ).value;
		var percent = UI.num( root, 'percent' );
		var floor = UI.num( root, 'floor' );
		var err = root.querySelector( '#err' );

		if ( UI.aprTooHigh( root, [ 'apr' ] ) ) {
			return UI.fail( root, err, UI.APR_MAX_MSG );
		}
		var negative = UI.hasNegative( root, [ 'balance', 'apr', 'percent', 'floor' ] );
		if ( negative || balance <= 0 ) {
			err.textContent = negative ? UI.NEGATIVE_MSG : 'Enter a balance greater than 0.';
			err.style.display = 'block';
			UI.toggleResults( root, false );
			return;
		}
		err.style.display = 'none';
		UI.toggleResults( root, true );

		var formula = { balance: balance, apr: apr, percent: percent, floor: floor, method: method, interestPlusPercent: plusPercent, interestPlusFixed: plusFixed, roundPercentPart: roundPercent, roundUpToDollar: roundUp };
		var minPay = F.estimateMinimumPayment( formula );
		root.querySelector( '#stat-min' ).textContent = F.currency( minPay );

		var sim = F.simulateMinimumOnly( formula );

		if ( sim.neverPaysOff ) {
			root.querySelector( '#stat-months' ).textContent = sim.capped ? 'More than 50 years' : 'Never at this rate';
			root.querySelector( '#stat-interest' ).textContent = '—';
			root.querySelector( '#stat-total' ).textContent = '—';
		} else {
			root.querySelector( '#stat-months' ).textContent = F.monthsToYearsMonths( sim.months );
			root.querySelector( '#stat-interest' ).textContent = F.currency( sim.totalInterest );
			root.querySelector( '#stat-total' ).textContent = F.currency( sim.totalPaid );
		}

		// Audit FIX-035: the same balance paid with this month's minimum held
		// fixed, instead of letting it shrink with the balance.
		var fixed = F.amortize( { balance: balance, apr: apr, payment: minPay } );
		var fixedBox = root.querySelector( '#fixedbox' );
		if ( fixed.neverPaysOff ) {
			root.querySelector( '#stat-fixed-months' ).textContent = F.neverText( fixed );
			root.querySelector( '#stat-fixed-interest' ).textContent = '—';
		} else {
			root.querySelector( '#stat-fixed-months' ).textContent = F.monthsToYearsMonths( fixed.months );
			root.querySelector( '#stat-fixed-interest' ).textContent = F.currency( fixed.totalInterest );
		}
		if ( ! fixed.neverPaysOff && ( sim.neverPaysOff || fixed.months < sim.months ) ) {
			fixedBox.style.display = '';
			fixedBox.innerHTML = '<span class="cmc-answer-label">Keep paying ' + F.currency( minPay ) + '</span><p>If you keep paying this month\'s minimum of ' + F.currency( minPay ) + ' every month instead of letting it shrink, you\'d be debt-free in ' + F.monthsToYearsMonths( fixed.months ) + ' and pay ' + F.currency( fixed.totalInterest ) + ' in interest' +
				( sim.neverPaysOff ? '.' : ': ' + ( sim.months - fixed.months ) + ' months sooner, saving ' + F.currency( sim.totalInterest - fixed.totalInterest ) + '.' ) + '</p>';
		} else {
			fixedBox.style.display = 'none';
			fixedBox.innerHTML = '';
		}

		var warn = root.querySelector( '#warnbox' );
		if ( ! sim.neverPaysOff && sim.totalInterest > balance ) {
			warn.innerHTML = '<span class="cmc-answer-label">Reality check</span><p>Paying only the minimum on this balance costs ' + F.currency( sim.totalInterest ) + ' in interest — more than the original ' + F.currency( balance ) + ' balance — and takes ' + F.monthsToYearsMonths( sim.months ) + '. See the <a href="/calculators/extra-payment-savings-calculator/">Extra Payment Savings Calculator</a> to see how much a bigger payment saves.</p>';
		} else if ( sim.capped ) {
			warn.innerHTML = '<span class="cmc-answer-label">Reality check</span><p>Paying only the minimum, this balance would take more than 50 years (600 months) to pay off. Paying more than the minimum each month is the only practical way to clear it.</p>';
		} else if ( sim.neverPaysOff ) {
			warn.innerHTML = '<span class="cmc-answer-label">Reality check</span><p>At this balance and APR, the minimum payment formula you selected doesn\'t outpace interest — the balance would never be paid off under a minimum-only plan. In practice, issuers set a dollar floor partly to prevent this, but it signals you need to pay more than the minimum.</p>';
		} else {
			warn.innerHTML = '';
		}

		var chart = root.querySelector( '#chart-line' );
		if ( ! sim.neverPaysOff ) {
			chart.style.display = '';
			var balances = [ balance ].concat( sim.schedule.map( function ( r ) { return r.balance; } ) );
			var sBalances = C.downsample( balances, 40 );
			C.drawLineChart( chart, [ { data: sBalances, color: C.palette.warn } ], [ 'Now', 'Payoff' ] );
		} else {
			// Don't leave the previous (paid-off) chart on screen.
			chart.style.display = 'none';
		}
	}

	UI.onAnyChange( root, 'input, select', calc );
	calc();
	window.addEventListener( 'resize', UI.debounce( calc, 250 ) );
}());
