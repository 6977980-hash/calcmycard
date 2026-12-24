<?php
/**
 * Homepage: hub for all calculators. Targets the broad "credit card
 * calculators" intent while each individual calculator page targets its own
 * specific primary/long-tail keyword (see inc/data-calculators.php).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
$g19  = cmc_g19_rates();
$qa   = cmc_qa_status();
$mini = array(
	'balance' => 5000,
	'apr'     => (float) $g19['assessed'],
	'payment' => 150,
);
$est  = cmc_mini_estimate( $mini['balance'], $mini['apr'], $mini['payment'] );

$calc_url  = function ( $slug ) {
	return home_url( '/calculators/' . $slug . '/' );
};
$guide_url = function ( $slug ) {
	return home_url( '/guides/' . $slug . '/' );
};

// The four main tools get their own cards and copy; the rest follow in this
// order, then any calculator not named here, so a new one always shows up.
$top_tools = array(
	'credit-card-interest-calculator' => 'See how much of each payment goes to interest, month by month, and what the balance costs you by the time it is paid off.',
	'credit-card-apr-calculator'      => 'Turn an APR into dollars: what your rate costs per month and per year on the balance you carry.',
	'minimum-payment-calculator'      => 'Check your minimum payment with the Chase, Citi, Capital One, Discover or American Express formula, and see what paying only that costs.',
	'credit-card-payoff-calculator'   => 'Find your debt-free date from a monthly payment, or the payment you need to be done by a date you pick.',
);
$next      = array( 'cash-advance-calculator', 'daily-periodic-rate-calculator', 'deferred-interest-calculator', 'intro-apr-calculator' );
$all_slugs = array_column( cmc_calculators(), 'slug' );
$more      = array_diff( array_unique( array_merge( $next, $all_slugs ) ), array_keys( $top_tools ) );
?>

<div class="cmc-page-hero cmc-page-hero--home">
	<div class="cmc-container cmc-hero-grid">
		<div class="cmc-hero-copy">
			<span class="cmc-eyebrow"><?php echo (int) cmc_calculator_count(); ?> Free Tools &middot; No Sign-Up</span>
			<h1>Credit Card Interest &amp; Payoff Calculators</h1>
			<p class="cmc-dek"><?php echo esc_html( cmc_calculator_count_word() ); ?> free calculators to help you estimate what your credit card costs — and how to pay it off faster.</p>
		</div>
		<section class="cmc-mini-calc" id="cmc-mini-calc" aria-labelledby="mini-title">
			<h2 id="mini-title">Estimate your monthly credit card interest</h2>
			<div class="cmc-mini-fields">
				<div class="cmc-field">
					<label for="mini-balance">Balance ($)</label>
					<input type="number" id="mini-balance" value="<?php echo esc_attr( $mini['balance'] ); ?>" min="0" step="0.01" inputmode="decimal" />
				</div>
				<div class="cmc-field">
					<label for="mini-apr">APR (%)</label>
					<input type="number" id="mini-apr" value="<?php echo esc_attr( $g19['assessed'] ); ?>" min="0" step="0.01" inputmode="decimal" aria-describedby="mini-note" />
				</div>
				<div class="cmc-field">
					<label for="mini-payment">Monthly payment ($)</label>
					<input type="number" id="mini-payment" value="<?php echo esc_attr( $mini['payment'] ); ?>" min="0" step="0.01" inputmode="decimal" />
				</div>
			</div>
			<p class="cmc-calc-error" id="mini-err" role="alert"></p>
			<dl class="cmc-mini-results">
				<div class="cmc-mini-main"><dt>Interest this month</dt><dd id="mini-interest" aria-live="polite" aria-atomic="true">$<?php echo esc_html( number_format( $est['interest'], 2 ) ); ?></dd></div>
				<div><dt>Time to pay off</dt><dd id="mini-months"><?php echo esc_html( cmc_years_months( $est['months'] ) ); ?></dd></div>
				<div><dt>Total interest</dt><dd id="mini-total">$<?php echo esc_html( number_format( $est['total'], 2 ) ); ?></dd></div>
			</dl>
			<a class="cmc-btn" id="mini-full" href="<?php echo esc_url( $calc_url( 'credit-card-interest-calculator' ) ); ?>">See the full breakdown &rarr;</a>
			<p class="cmc-mini-note" id="mini-note">Starts at <?php echo esc_html( $g19['assessed'] ); ?>%, the Federal Reserve average for accounts charged interest (<?php echo esc_html( $g19['quarter'] ); ?>). Estimate uses APR &divide; 12 with no new charges, so your statement may differ.</p>
		</section>
	</div>
</div>

<div class="cmc-container">
	<ul class="cmc-trust-strip">
		<li><strong>Free, no account</strong> No sign-up, no login and no ads.</li>
		<li><strong>Your numbers stay private</strong> The math runs in your browser, and what you type is never sent to Google Analytics. <a href="<?php echo esc_url( home_url( '/privacy-policy/' ) ); ?>">Privacy Policy</a></li>
		<li><strong><?php echo (int) $qa['cases']; ?> automated tests</strong> Built by Ali Ahmad and checked against hand-worked examples. <a href="<?php echo esc_url( home_url( '/methodology/' ) ); ?>">How we test</a></li>
		<li><strong>Primary sources</strong> Rules link to the CFPB, the Federal Reserve or Regulation Z.</li>
	</ul>
	<?php cmc_render_ad_slot( 'leaderboard', 'Advertisement' ); ?>
</div>

<div class="cmc-container" style="padding-bottom: 20px;">

	<h2>Start With These Four Calculators</h2>
	<div class="cmc-hub-grid cmc-hub-grid--top">
		<?php foreach ( $top_tools as $slug => $text ) : ?>
			<?php $calc = cmc_get_calculator( $slug ); ?>
			<div class="cmc-hub-card">
				<h3><a href="<?php echo esc_url( $calc_url( $slug ) ); ?>"><?php echo esc_html( $calc['title'] ); ?></a></h3>
				<p class="cmc-muted"><?php echo esc_html( $text ); ?></p>
				<a class="cmc-hub-cta" href="<?php echo esc_url( $calc_url( $slug ) ); ?>">Open calculator &rarr;</a>
			</div>
		<?php endforeach; ?>
	</div>

	<?php
	// Flagship answer box for the site's primary target keyword.
	cmc_render_answer_box(
		'Quick Answer',
		'A credit card interest calculator shows how much of your payment goes to interest versus principal, based on your balance, APR, and payment amount. Many issuers apply a daily periodic rate (your APR &divide; 365) to your average daily balance; most of our calculators use a simplified monthly model (APR &divide; 12), so your statement may differ. Use the <a href="' . esc_url( $calc_url( 'credit-card-interest-calculator' ) ) . '">Credit Card Interest Calculator</a> to see your estimated interest and payoff results.'
	);
	?>

	<section class="cmc-apr-snapshot" aria-labelledby="apr-title">
		<h2 id="apr-title">Average Credit Card APR Right Now</h2>
		<dl>
			<div><dt>Accounts charged interest</dt><dd><?php echo esc_html( $g19['assessed'] ); ?>%</dd></div>
			<div><dt>All accounts</dt><dd><?php echo esc_html( $g19['all'] ); ?>%</dd></div>
		</dl>
		<p>Federal Reserve <a href="https://www.federalreserve.gov/releases/g19/current/default.htm" target="_blank" rel="noopener">G.19 release</a> of <?php echo esc_html( $g19['released'] ); ?>, covering <?php echo esc_html( $g19['quarter'] ); ?>. See the <a href="<?php echo esc_url( $guide_url( 'average-credit-card-interest-rate-2026' ) ); ?>">average credit card interest rate</a> guide for the trend and why the two averages differ.</p>
	</section>

	<h2><?php echo (int) count( $more ); ?> More Calculators</h2>
	<div class="cmc-hub-grid">
		<?php foreach ( $more as $slug ) : ?>
			<?php $calc = cmc_get_calculator( $slug ); ?>
			<div class="cmc-hub-card">
				<h3><a href="<?php echo esc_url( $calc_url( $slug ) ); ?>"><?php echo esc_html( $calc['title'] ); ?></a></h3>
				<p class="cmc-muted"><?php echo esc_html( $calc['dek'] ); ?></p>
				<a class="cmc-hub-cta" href="<?php echo esc_url( $calc_url( $slug ) ); ?>">Open calculator &rarr;</a>
			</div>
		<?php endforeach; ?>
	</div>

	<h2>Popular Guides</h2>
	<div class="cmc-hub-grid cmc-hub-grid--guides">
		<?php
		$featured_slugs = array( 'how-does-credit-card-interest-work', 'how-to-avoid-credit-card-interest', 'average-credit-card-interest-rate-2026', 'credit-card-interest-calculator-excel-template', 'pay-in-full-vs-minimum-payment', 'balance-transfer-fees-explained' );
		foreach ( $featured_slugs as $aslug ) :
			$a = cmc_get_article( $aslug );
			if ( ! $a ) {
				continue;
			}
			?>
			<div class="cmc-hub-card">
				<h3><a href="<?php echo esc_url( $guide_url( $a['slug'] ) ); ?>"><?php echo esc_html( $a['title'] ); ?></a></h3>
				<p class="cmc-muted"><?php echo esc_html( ! empty( $a['card_description'] ) ? $a['card_description'] : $a['meta_description'] ); ?></p>
			</div>
		<?php endforeach; ?>
	</div>
	<p><a href="<?php echo esc_url( home_url( '/guides/' ) ); ?>">See all <?php echo (int) count( cmc_articles() ); ?> guides &rarr;</a></p>

	<?php
	cmc_render_faqs( cmc_home_faqs(), 'Frequently Asked Questions' );

	cmc_render_author_box( 'site' );
	?>
</div>

<?php get_footer(); ?>
