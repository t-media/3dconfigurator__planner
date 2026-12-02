<?php
// Zapis konfiguracji planera: POST JSON -> public/data/configurations/{uuid}.json
// Odczyt to zwykły plik statyczny (data/configurations/{uuid}.json), więc tu jest tylko zapis.
// W Laravelu zastąpi to trasa POST /api/configurations (np. zapis do bazy) – format JSON zostaje ten sam.

header('Content-Type: application/json; charset=utf-8');

function fail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    fail(405, 'Dozwolona tylko metoda POST.');
}

$raw = file_get_contents('php://input', false, null, 0, 5 * 1024 * 1024 + 1);
if ($raw === false || strlen($raw) > 5 * 1024 * 1024) {
    fail(413, 'Konfiguracja jest za duża (maks. 5 MB).');
}

$data = json_decode($raw, true);
if (!is_array($data) || !isset($data['walls']) || !is_array($data['walls'])) {
    fail(400, 'Niepoprawny JSON konfiguracji.');
}

$uuid = $data['uuid'] ?? '';
// tylko UUID – nazwa pliku nie może wyjść poza katalog konfiguracji
if (!is_string($uuid) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $uuid)) {
    fail(422, 'Brak poprawnego uuid konfiguracji.');
}
$uuid = strtolower($uuid);

$dir = dirname(__DIR__) . '/data/configurations';
if (!is_dir($dir) && !mkdir($dir, 0775, true)) {
    fail(500, 'Nie można utworzyć katalogu konfiguracji.');
}

$json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if (file_put_contents("$dir/$uuid.json", $json . "\n", LOCK_EX) === false) {
    fail(500, 'Nie można zapisać pliku konfiguracji.');
}

echo json_encode(['uuid' => $uuid, 'url' => "data/configurations/$uuid.json"], JSON_UNESCAPED_SLASHES);
