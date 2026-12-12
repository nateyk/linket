<?php

namespace Tests\Unit;

use Common\Files\Uploads\UploadBackend;
use Common\Files\Uploads\UploadLocationFingerprint;
use Common\Files\Uploads\UploadType;
use Tests\TestCase;

class UploadLocationFingerprintTest extends TestCase
{
    public function test_remote_principal_changes_location_but_password_rotation_does_not(): void
    {
        $type = new UploadType('digitalProductFiles', ['prefix' => 'private']);
        $fingerprint = new UploadLocationFingerprint();
        $backend = new UploadBackend([
            'id' => 'remote',
            'name' => 'Private remote',
            'type' => 'sftp',
            'root' => 'uploads',
            'config' => [
                'host' => 'storage.example.test',
                'username' => 'creator-a',
                'password' => 'old-password',
            ],
        ]);
        $rotatedPassword = new UploadBackend([
            'id' => 'remote',
            'name' => 'Private remote',
            'type' => 'sftp',
            'root' => 'uploads',
            'config' => [
                'host' => 'storage.example.test',
                'username' => 'creator-a',
                'password' => 'new-password',
            ],
        ]);
        $differentPrincipal = new UploadBackend([
            'id' => 'remote',
            'name' => 'Private remote',
            'type' => 'sftp',
            'root' => 'uploads',
            'config' => [
                'host' => 'storage.example.test',
                'username' => 'creator-b',
                'password' => 'old-password',
            ],
        ]);

        $original = $fingerprint->for($type, $backend);

        $this->assertSame($original, $fingerprint->for($type, $rotatedPassword));
        $this->assertNotSame($original, $fingerprint->for($type, $differentPrincipal));
    }

    public function test_remote_url_path_is_included_without_url_userinfo(): void
    {
        $type = new UploadType('digitalProductFiles', ['prefix' => 'private']);
        $fingerprint = new UploadLocationFingerprint();
        $backend = new UploadBackend([
            'id' => 'webdav',
            'name' => 'Private WebDAV',
            'type' => 'webdav',
            'root' => 'uploads',
            'config' => [
                'baseUri' => 'https://first:old-password@dav.example.test/remote.php/files/creator',
                'username' => 'creator-a',
                'password' => 'old-password',
            ],
        ]);
        $changedUrlCredentials = new UploadBackend([
            'id' => 'webdav',
            'name' => 'Private WebDAV',
            'type' => 'webdav',
            'root' => 'uploads',
            'config' => [
                'baseUri' => 'https://second:new-password@dav.example.test/remote.php/files/creator',
                'username' => 'creator-a',
                'password' => 'new-password',
            ],
        ]);
        $changedPath = new UploadBackend([
            'id' => 'webdav',
            'name' => 'Private WebDAV',
            'type' => 'webdav',
            'root' => 'uploads',
            'config' => [
                'baseUri' => 'https://first:old-password@dav.example.test/remote.php/files/other',
                'username' => 'creator-a',
                'password' => 'old-password',
            ],
        ]);

        $original = $fingerprint->for($type, $backend);

        $this->assertSame($original, $fingerprint->for($type, $changedUrlCredentials));
        $this->assertNotSame($original, $fingerprint->for($type, $changedPath));
    }

    public function test_object_storage_key_id_is_included_but_secret_is_not(): void
    {
        $type = new UploadType('digitalProductFiles', ['prefix' => 'private']);
        $fingerprint = new UploadLocationFingerprint();
        $backend = new UploadBackend([
            'id' => 's3',
            'name' => 'Private S3',
            'type' => 's3_compatible',
            'root' => 'uploads',
            'config' => [
                'endpoint' => 'https://objects.example.test',
                'bucket' => 'private-files',
                'key' => 'account-a-key-id',
                'secret' => 'old-secret',
            ],
        ]);
        $rotatedSecret = new UploadBackend([
            'id' => 's3',
            'name' => 'Private S3',
            'type' => 's3_compatible',
            'root' => 'uploads',
            'config' => [
                'endpoint' => 'https://objects.example.test',
                'bucket' => 'private-files',
                'key' => 'account-a-key-id',
                'secret' => 'new-secret',
            ],
        ]);
        $differentKeyId = new UploadBackend([
            'id' => 's3',
            'name' => 'Private S3',
            'type' => 's3_compatible',
            'root' => 'uploads',
            'config' => [
                'endpoint' => 'https://objects.example.test',
                'bucket' => 'private-files',
                'key' => 'account-b-key-id',
                'secret' => 'old-secret',
            ],
        ]);

        $original = $fingerprint->for($type, $backend);

        $this->assertSame($original, $fingerprint->for($type, $rotatedSecret));
        $this->assertNotSame($original, $fingerprint->for($type, $differentKeyId));
    }
}
