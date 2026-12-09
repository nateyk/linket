web: mkdir -p storage/tus && exec vendor/bin/heroku-php-apache2 -F deploy/heroku/php-fpm.conf public/
worker: exec php artisan horizon
clock: exec php artisan schedule:work
