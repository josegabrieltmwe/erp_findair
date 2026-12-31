<?php

declare(strict_types=1);

namespace Findair\Bff\Tests;

use Slim\Psr7\Factory\StreamFactory;
use Slim\Psr7\UploadedFile;

/**
 * Subidas con sesión de usuario. PHP consume el cuerpo `multipart/form-data` (php://input queda vacío) y lo entrega ya
 * troceado en $_POST y $_FILES: el BFF tiene que volver a montarlo o el API recibe una petición de longitud 0.
 */
final class MultipartForwardTest extends AppTestCase
{
    /**
     * @param array<string,mixed> $fields
     * @param array<string,mixed> $files
     */
    private function upload(array $fields, array $files, array $extra = [], ?string $csrfOverride = null): \Psr\Http\Message\ResponseInterface
    {
        $sid = $this->loginSession();
        $csrf = $csrfOverride ?? 'csrf-token';
        $request = $this->request('POST', '/bff/v1/things', $sid, $extra + [
            'Origin' => self::ORIGIN, 'X-CSRF-Token' => $csrf, 'Content-Type' => 'multipart/form-data; boundary=navegador',
        ])->withParsedBody($fields)->withUploadedFiles($files);

        return $this->send($request);
    }

    private function file(string $content, string $name, int $error = UPLOAD_ERR_OK): UploadedFile
    {
        return new UploadedFile((new StreamFactory())->createStream($content), $name, 'application/pdf', strlen($content), $error);
    }

    public function testFieldsAndFilesAreRebuiltForTheApi(): void
    {
        $this->boot([$this->upstreamOk('{"success":true}')]);
        $response = $this->upload(
            ['id' => '7', 'tags' => ['a', 'b']],
            ['file' => $this->file('%PDF-1.4 uno', 'uno.pdf'), 'more' => [$this->file('dos', 'dos.pdf')], 'none' => $this->file('', '', UPLOAD_ERR_NO_FILE)],
        );

        self::assertSame(200, $response->getStatusCode());
        $sent = $this->history[array_key_last($this->history)]['request'];
        $type = $sent->getHeaderLine('Content-Type');
        self::assertStringStartsWith('multipart/form-data; boundary=', $type);
        self::assertStringNotContainsString('navegador', $type);
        $body = (string) $sent->getBody();
        foreach (['name="id"', "\r\n\r\n7\r\n", 'name="tags[0]"', 'name="tags[1]"', 'name="file"; filename="uno.pdf"', '%PDF-1.4 uno', 'name="more[0]"; filename="dos.pdf"'] as $piece) {
            self::assertStringContainsString($piece, $body);
        }
        self::assertStringNotContainsString('name="none"', $body);
    }

    public function testAnUploadStillNeedsCsrf(): void
    {
        $this->boot();
        $response = $this->upload(['id' => '7'], ['file' => $this->file('x', 'x.pdf')], [], 'otro');

        self::assertSame(403, $response->getStatusCode());
        self::assertCount(0, $this->history);
    }

    public function testAFileRejectedByPhpForItsSizeIsA413(): void
    {
        $this->boot();
        $response = $this->upload(['id' => '7'], ['file' => $this->file('', 'x.pdf', UPLOAD_ERR_INI_SIZE)]);

        self::assertSame(413, $response->getStatusCode());
        self::assertCount(0, $this->history);
    }

    public function testAnUploadOverTheRouteLimitIsA413(): void
    {
        $this->boot();
        self::assertSame(413, $this->upload([], ['file' => $this->file(str_repeat('a', 2 * 1024 * 1024), 'x.pdf')])->getStatusCode());
        // post_max_size superado: PHP deja $_POST y $_FILES vacíos y solo queda la longitud declarada.
        self::assertSame(413, $this->upload([], [], ['Content-Length' => (string) (50 * 1024 * 1024)])->getStatusCode());
        self::assertCount(0, $this->history);
    }
}
