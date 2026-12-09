web: mkdir -p storage/tus && exec vendor/bin/heroku-php-apache2 public/
worker: exec php artisan horizon
clock: exec php artisan schedule:work
