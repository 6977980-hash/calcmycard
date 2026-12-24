<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
get_header();
?>
<div class="cmc-page-hero">
	<div class="cmc-container">
		<?php cmc_render_breadcrumbs(); ?>
	</div>
</div>
<div class="cmc-container cmc-content-narrow" style="padding-block: 20px 60px;">
	<?php
	while ( have_posts() ) :
		the_post();
		the_title( '<h1>', '</h1>' );
		the_content();
	endwhile;
	?>
</div>
<?php get_footer(); ?>
