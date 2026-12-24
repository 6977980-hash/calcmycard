/**
 * Debt Consolidation vs. Balance Transfer Calculator — compares a fixed-rate
 * personal loan against a balance-transfer card, total cost side by side.
 */
(function () {
	'use strict';
	var root = document.getElementById( 'cmc-calc-consolidationvstransfer' );
	if ( ! root ) { return; }

	var F = window.CMCFinance, UI = window.CMCUI, C = window.CMCChart;

	root.innerHTML =
		UI.formGrid( [
			UI.field( { id: 'balance', label: 'Total balance to pay off', value: 8000, min: 0, step: '0.01' } ),
		] ) +
		'<h3 style="margin-top:24px;">Option A: Balance Transfer Card</h3>' +
		UI.formGrid( [
			UI.field( { id: 'feePercent', label: 'Transfer fee (%)', value: 3, min: 0, step: '0.1' } ),
			UI.field( { id: 'promoApr', label: 'Promo APR (%)', value: 0, min: 0, step: '0.01' } ),
			UI.field( { id: 'promoMonths', label: 'Promo period (months)', value: 18, min: 1, step: '1' } ),
			UI.field( { id: 'goToApr', label: 'APR after promo (%)', value: 24.99, min: 0, step: '0.01' } ),
		] ) +
		'<h3 style="margin-top:24px;">Option B: Debt Consolidation Loan</h3>' +
		UI.formGrid( [
			UI.field( { id: 'loanApr', label: 'Annual loan interest rate (%)', value: 12.99, min: 0, step: '0.01', hint: 'The interest rate, not the APR: a loan\'s APR already includes the origination fee. If you only know the APR, enter it here and set the fee to 0' } ),
			UI.field( { id: 'loanTerm', label: 'Loan term (months)', value: 36, min: 1, step: '1' } ),
			UI.field( { id: 'originationFee', label: 'Origination fee (%)', value: 2, min: 0, step: '0.1' } ),
			UI.field( { id: 'feeMode', label: 'Origination fee is', type: 'select', value: 'added', options: [
				{ value: 'added', label: 'Added to the loan' },
				{ value: 'deducted', label: 'Taken out of the loan money' },
			] } ),
		] ) +
		UI.errorBox( 'err' ) +
		'<div class="cmc-results is-visible" id="results">' +
			UI.statsRow( [
				{ id: 'stat-transfer-cost', label: 'Balance transfer: total cost', value: '' },
				{ id: 'stat-loan-cost', label: 'Consolidation loan: total cost', value: '' },
				{ id: 'stat-loan-payment', label: 'Consolidation loan: monthly payment', value: '' },
				{ id: 'stat-winner', label: 'Cheaper in total cost', value: '', highlight: true },
			] ) +
			'<div class="cmc-chart-wrap"><canvas id="chart-bar" height="220"></canvas></div>' +
			'<div class="cmc-answer-box" id="answer"></div>' +
		'</div>';

	function simulateBlended( balance, apr1, months1, apr2, payment ) {
		var r1 = F.monthlyRate( apr1 ), r2 = F.monthlyRate( apr2 );
		var bal = balance, month = 0, totalInterest = 0, neverPaysOff = false;
		while ( bal > 0.005 && month < 600 ) {
			month++;
			var rate = month <= months1 ? r1 : r2;
			var interest = bal * rate;
			var pay = Math.min( payment, bal + interest );
			var principal = pay - interest;
			if ( principal <= 1e-9 ) { neverPaysOff = true; break; }
			bal = Math.max( 0, bal - principal );
			totalInterest += interest;
		}
		// Still owing after 50 years counts as not paying off, too.
		var capped = ! neverPaysOff && bal > 0.005;
		if ( capped ) { neverPaysOff = true; }
		return { months: neverPaysOff ? null : month, totalInterest: totalInterest, neverPaysOff: neverPaysOff, capped: capped };
	}

	function loanPayment( principal, apr, months ) {
		var r = F.monthlyRate( apr );
		if ( r === 0 ) { return principal / months; }
		return principal * r / ( 1 - Math.pow( 1 + r, -months ) );
	}

	function calc() {
		var balance = UI.num( root, 'balance' );
		var feePercent = UI.num( root, 'feePercent' );
		var promoApr = UI.num( root, 'promoApr' );
		var promoMonths = UI.num( root, 'promoMonths' );
		var goToApr = UI.num( root, 'goToApr' );
		var loanApr = UI.num( root, 'loanApr' );
		var loanTerm = UI.num( root, 'loanTerm' );
		var originationFee = UI.num( root, 'originationFee' );
		var feeDeducted = root.querySelector( '#feeMode' ).value === 'deducted';
		var err = root.querySelector( '#err' );

		if ( UI.aprTooHigh( root, [ 'promoApr', 'goToApr', 'loanApr' ] ) ) {
			return UI.fail( root, err, UI.APR_MAX_MSG );
		}
		var negative = UI.hasNegative( root, [ 'balance', 'feePercent', 'promoApr', 'goToApr', 'loanApr', 'originationFee' ] );
		var wholeMonths = promoMonths === Math.floor( promoMonths ) && loanTerm === Math.floor( loanTerm );
		if ( negative || balance <= 0 || promoMonths < 1 || loanTerm < 1 || ! wholeMonths || ( feeDeducted && originationFee >= 100 ) ) {
			err.textContent = negative ? UI.NEGATIVE_MSG : ( feeDeducted && originationFee >= 100 ? 'An origination fee taken out of the loan money must be under 100%.' : 'Enter a balance greater than 0, and a promo period and loan term of at least 1 whole month.' );
			err.style.display = 'block';
			UI.toggleResults( root, false );
			return;
		}
		err.style.display = 'none';
		UI.toggleResults( root, true );

		// Option A: the fixed payment that clears the balance plus the fee
		// exactly when the promo ends, promo interest included. Rounded UP to
		// the cent so paying the displayed amount always clears it.
		var fee = balance * ( feePercent / 100 );
		var flatPayment = Math.ceil( loanPayment( balance + fee, promoApr, promoMonths ) * 100 - 1e-9 ) / 100;
		var transferSim = simulateBlended( balance + fee, promoApr, promoMonths, goToApr, flatPayment );
		var transferCost = transferSim.neverPaysOff ? null : ( transferSim.totalInterest + fee );

		// Option B: fixed-rate installment loan. The fee is either added to
		// the amount borrowed, or taken out of the loan money, in which case
		// you borrow enough that what's left still clears the balance.
		var borrowed = feeDeducted ? balance / ( 1 - originationFee / 100 ) : balance * ( 1 + originationFee / 100 );
		var payment = loanPayment( borrowed, loanApr, loanTerm );
		var totalPaid = payment * loanTerm;
		var loanCost = ( totalPaid - balance ) ; // interest + fees beyond principal

		root.querySelector( '#stat-transfer-cost' ).textContent = transferCost == null ? ( transferSim.capped ? 'Over 50 years to pay off' : 'Never pays off' ) : F.currency( transferCost );
		root.querySelector( '#stat-loan-cost' ).textContent = F.currency( loanCost );
		root.querySelector( '#stat-loan-payment' ).textContent = F.currency( payment ) + '/mo';

		var answer = root.querySelector( '#answer' );

		// What the go-to APR would do: the transfer at the loan's payment,
		// when that is too small to clear it during the promo.
		var lowerNote = '';
		if ( Math.round( payment * 100 ) < Math.round( flatPayment * 100 ) ) {
			var lower = simulateBlended( balance + fee, promoApr, promoMonths, goToApr, payment );
			lowerNote = ' If you paid only the loan\'s ' + F.currency( payment ) + '/mo on the transfer card, ' + ( lower.neverPaysOff ?
				( lower.capped ? 'it would take more than 50 years to pay off.' : 'that wouldn\'t cover the interest, so it would never be paid off.' ) :
				'it would take ' + lower.months + ' months and cost ' + F.currency( lower.totalInterest + fee ) + ' in total' + ( lower.months > promoMonths ? ', because what\'s left after the promo is charged ' + F.percent( goToApr ) + ' APR.' : '.' ) );
		}

		if ( transferCost != null ) {
			var winner = transferCost < loanCost ? 'Balance Transfer' : 'Consolidation Loan';
			root.querySelector( '#stat-winner' ).textContent = winner;
			var diff = Math.abs( transferCost - loanCost );
			answer.innerHTML = '<span class="cmc-answer-label">Bottom line</span><p>Based on these numbers, the <strong>' + winner + '</strong> option costs about ' + F.currency( diff ) + ' less in total fees and interest. The monthly payments differ, though: <strong>' + F.currency( flatPayment ) + '/mo</strong> for ' + promoMonths + ' months on the balance transfer vs <strong>' + F.currency( payment ) + '/mo</strong> for ' + loanTerm + ' months on the loan. The transfer payment is what clears the balance, fee and any promo interest by the end of the promo.' + lowerNote + ' If your budget can\'t support the higher payment, the fixed loan payment may be more realistic.</p>';
			C.drawBarChart( root.querySelector( '#chart-bar' ), [
				{ label: 'Balance Transfer', value: transferCost, color: C.palette.accent },
				{ label: 'Consolidation Loan', value: loanCost, color: C.palette.brand },
			] );
		} else {
			root.querySelector( '#stat-winner' ).textContent = 'Consolidation Loan';
			answer.innerHTML = '<span class="cmc-answer-label">Bottom line</span><p>The balance transfer option doesn\'t fully pay off within the assumptions given — the fixed-rate consolidation loan is the more predictable option here since its payment and payoff date are both fixed in advance.</p>';
			C.drawBarChart( root.querySelector( '#chart-bar' ), [
				{ label: 'Consolidation Loan', value: loanCost, color: C.palette.brand },
			] );
		}
	}

	UI.onAnyChange( root, 'input, select', calc );
	calc();
	window.addEventListener( 'resize', UI.debounce( calc, 250 ) );
}());
