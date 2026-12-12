<?php

namespace Common\Files\Uploads;

use InvalidArgumentException;

final class UploadLocationFingerprint
{
    private const LOCATION_OPTIONS = [
        'account_id',
        'base_path',
        'bucket',
        'host',
        'path_style_endpoint',
        'port',
        'prefix',
        'region',
        'root',
        'scheme',
        'use_path_style_endpoint',
    ];

    public function for(UploadType|string $type, UploadBackend|string $backend): string
    {
        $type = is_string($type) ? Uploads::type($type) : $type;
        $backend = is_string($backend) ? Uploads::backend($backend) : $backend;

        if ($type === null || $backend === null) {
            throw new InvalidArgumentException('The upload storage location could not be resolved.');
        }

        $location = new UploadDiskLocation($type, $backend);
        $identity = [
            'backend_id' => $backend->id,
            'backend_type' => $backend->type,
            'driver' => $backend->flysystemDriver(),
            'root' => $backend->isLocal()
                ? $this->normalizePath($location->root)
                : trim(str_replace('\\', '/', $location->root), '/'),
            'prefix' => trim($location->prefix, '/'),
            'options' => $this->locationOptions($backend),
        ];

        return hash('sha256', json_encode($identity, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
    }

    private function locationOptions(UploadBackend $backend): array
    {
        $options = array_intersect_key($backend->config, array_flip(self::LOCATION_OPTIONS));
        if (isset($backend->config['endpoint']) && is_string($backend->config['endpoint'])) {
            $endpoint = parse_url($backend->config['endpoint']);
            if (is_array($endpoint)) {
                $options['endpoint'] = array_intersect_key(
                    $endpoint,
                    array_flip(['scheme', 'host', 'port', 'path']),
                );
            } else {
                $options['endpoint'] = strtok($backend->config['endpoint'], '?');
            }
        }

        ksort($options);
        if (isset($options['endpoint']) && is_array($options['endpoint'])) {
            ksort($options['endpoint']);
        }

        return $options;
    }

    private function normalizePath(string $path): string
    {
        if ($path === '') {
            return '';
        }

        $path = str_replace('\\', '/', $path);
        [$probe, $missingParts] = $this->nearestExistingAncestor($path);
        $resolvedPath = realpath($probe);
        if ($resolvedPath === false) {
            return rtrim($path, '/');
        }

        $normalizedPath = rtrim(str_replace('\\', '/', $resolvedPath), '/');
        if ($missingParts !== []) {
            $normalizedPath .= '/'.implode('/', $missingParts);
        }

        return rtrim(str_replace('\\', '/', $normalizedPath), '/');
    }

    private function nearestExistingAncestor(string $path): array
    {
        $probe = $path;
        $missingParts = [];

        while (!file_exists($probe)) {
            $parent = dirname($probe);
            if ($parent === $probe) {
                break;
            }
            array_unshift($missingParts, basename($probe));
            $probe = $parent;
        }

        return [$probe, $missingParts];
    }
}
