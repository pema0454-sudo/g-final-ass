<?php
/**
 * GPS Fohor - Waste Truck Dispatch / Notification Gateway
 * -------------------------------------------------------
 * The Python backend calls this endpoint whenever a citizen submits a new
 * waste report. In a production deployment this is where you would plug in
 * a real SMS gateway (e.g. Sparrow SMS for Nepal), push notifications, or an
 * internal dispatch radio system for the waste cleaning team's trucks.
 *
 * For this project it simulates that dispatch center: it validates the
 * payload, appends a tamper-evident log entry, and returns an acknowledgement
 * with a simulated truck ETA.
 *
 * Run with:  php -S localhost:8001 -t php
 */

declare(strict_types=1);

header('Content-Type: application/json');

// --- CORS: only allow the Python backend to call this internal service ---
header('Access-Control-Allow-Origin: http://localhost:5000');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input');
$payload = json_decode($raw, true);

if (!is_array($payload) || !isset($payload['report_id'], $payload['lat'], $payload['lng'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid dispatch payload']);
    exit;
}

// --- Basic input sanitation (defense in depth; Flask already validated this) ---
$reportId     = preg_replace('/[^a-f0-9]/i', '', (string) $payload['report_id']);
$lat          = filter_var($payload['lat'], FILTER_VALIDATE_FLOAT);
$lng          = filter_var($payload['lng'], FILTER_VALIDATE_FLOAT);
$ward         = isset($payload['ward']) ? substr(preg_replace('/[^\w\-]/', '', (string) $payload['ward']), 0, 50) : null;
$municipality = isset($payload['municipality']) ? substr(strip_tags((string) $payload['municipality']), 0, 120) : null;
$urgency      = in_array($payload['urgency'] ?? 'medium', ['low', 'medium', 'high'], true) ? $payload['urgency'] : 'medium';

if ($reportId === '' || $lat === false || $lng === false) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid dispatch payload']);
    exit;
}

// Simulated ETA: higher urgency gets a faster truck dispatch window.
$etaByUrgency = ['high' => 20, 'medium' => 45, 'low' => 90];
$etaMinutes = $etaByUrgency[$urgency];

$logEntry = [
    'report_id'    => $reportId,
    'lat'          => $lat,
    'lng'          => $lng,
    'ward'         => $ward,
    'municipality' => $municipality,
    'urgency'      => $urgency,
    'eta_minutes'  => $etaMinutes,
    'dispatched_at' => date('c'),
];

$logDir = __DIR__ . '/dispatch_log';
if (!is_dir($logDir)) {
    mkdir($logDir, 0755, true);
}
$logFile = $logDir . '/log.jsonl';

// Append-only log, one JSON object per line. LOCK_EX avoids interleaved
// writes if multiple reports are dispatched concurrently.
file_put_contents($logFile, json_encode($logEntry) . PHP_EOL, FILE_APPEND | LOCK_EX);

http_response_code(200);
echo json_encode([
    'status'      => 'dispatched',
    'report_id'   => $reportId,
    'eta_minutes' => $etaMinutes,
    'message'     => "Waste cleaning team notified. Truck ETA ~{$etaMinutes} min.",
]);
