<?php
// ============================================
// API: Traductor Español - Zapoteco
// Endpoint principal
// ============================================

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once 'config.php';

$db = Database::getInstance();
$accion = $_GET['accion'] ?? $_POST['accion'] ?? '';

switch ($accion) {

    // ── TRADUCIR ──────────────────────────────────────
    case 'traducir':
        $termino    = trim($_GET['q'] ?? '');
        $direccion  = $_GET['dir'] ?? 'es-zap'; // es-zap | zap-es

        if (empty($termino)) {
            echo json_encode(['error' => true, 'mensaje' => 'Ingresa un término para traducir']);
            break;
        }

        // Columnas según dirección
        $col_buscar  = ($direccion === 'es-zap') ? 'espanol'  : 'zapoteco';
        $col_retorno = ($direccion === 'es-zap') ? 'zapoteco' : 'espanol';

        $sql = "SELECT d.*, c.nombre AS categoria_nombre, c.icono AS categoria_icono
                FROM diccionario d
                LEFT JOIN categorias c ON d.categoria_id = c.id
                WHERE d.$col_buscar LIKE ? AND d.activo = 1
                ORDER BY d.veces_buscado DESC
                LIMIT 10";

        $param = '%' . $termino . '%';
        $resultados = $db->fetchAll($sql, [$param], 's');

        // Registrar en historial
        $encontrado = !empty($resultados) ? 1 : 0;
        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        $db->query(
            "INSERT INTO historial (termino_buscado, direccion, encontrado, ip_usuario) VALUES (?, ?, ?, ?)",
            [$termino, $direccion, $encontrado, $ip],
            'ssis'
        );

        // Incrementar contador de búsquedas
        if ($encontrado) {
            $ids = implode(',', array_map(fn($r) => (int)$r['id'], $resultados));
            $db->query("UPDATE diccionario SET veces_buscado = veces_buscado + 1 WHERE id IN ($ids)");
        }

        echo json_encode([
            'error'      => false,
            'termino'    => $termino,
            'direccion'  => $direccion,
            'encontrado' => $encontrado,
            'total'      => count($resultados),
            'resultados' => $resultados
        ], JSON_UNESCAPED_UNICODE);
        break;

    // ── CATEGORÍAS ────────────────────────────────────
    case 'categorias':
        $sql = "SELECT c.*, COUNT(d.id) AS total_palabras
                FROM categorias c
                LEFT JOIN diccionario d ON c.id = d.categoria_id AND d.activo = 1
                GROUP BY c.id
                ORDER BY c.nombre";

        $cats = $db->fetchAll($sql);
        echo json_encode(['error' => false, 'categorias' => $cats], JSON_UNESCAPED_UNICODE);
        break;

    // ── PALABRAS POR CATEGORÍA ────────────────────────
    case 'por_categoria':
        $cat_id = (int)($_GET['id'] ?? 0);
        if (!$cat_id) {
            echo json_encode(['error' => true, 'mensaje' => 'ID de categoría inválido']);
            break;
        }

        $sql = "SELECT d.*, c.nombre AS categoria_nombre, c.icono AS categoria_icono
                FROM diccionario d
                LEFT JOIN categorias c ON d.categoria_id = c.id
                WHERE d.categoria_id = ? AND d.activo = 1
                ORDER BY d.espanol";

        $palabras = $db->fetchAll($sql, [$cat_id], 'i');
        echo json_encode(['error' => false, 'palabras' => $palabras], JSON_UNESCAPED_UNICODE);
        break;

    // ── PALABRA ALEATORIA ─────────────────────────────
    case 'aleatoria':
        $sql = "SELECT d.*, c.nombre AS categoria_nombre, c.icono AS categoria_icono
                FROM diccionario d
                LEFT JOIN categorias c ON d.categoria_id = c.id
                WHERE d.activo = 1
                ORDER BY RAND()
                LIMIT 1";

        $palabra = $db->fetchOne($sql);
        echo json_encode(['error' => false, 'palabra' => $palabra], JSON_UNESCAPED_UNICODE);
        break;

    // ── PALABRAS MÁS BUSCADAS ─────────────────────────
    case 'populares':
        $limite = min((int)($_GET['limite'] ?? 10), 50);
        $sql = "SELECT d.*, c.nombre AS categoria_nombre
                FROM diccionario d
                LEFT JOIN categorias c ON d.categoria_id = c.id
                WHERE d.activo = 1 AND d.veces_buscado > 0
                ORDER BY d.veces_buscado DESC
                LIMIT $limite";

        $populares = $db->fetchAll($sql);
        echo json_encode(['error' => false, 'populares' => $populares], JSON_UNESCAPED_UNICODE);
        break;

    // ── ENVIAR SUGERENCIA ─────────────────────────────
    case 'sugerir':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            echo json_encode(['error' => true, 'mensaje' => 'Método no permitido']);
            break;
        }

        $input    = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        $espanol  = trim($input['espanol'] ?? '');
        $zapoteco = trim($input['zapoteco'] ?? '');
        $nombre   = trim($input['nombre'] ?? '');
        $email    = trim($input['email'] ?? '');
        $pron     = trim($input['pronunciacion'] ?? '');

        if (empty($espanol) || empty($zapoteco)) {
            echo json_encode(['error' => true, 'mensaje' => 'Los campos español y zapoteco son obligatorios']);
            break;
        }

        $sql = "INSERT INTO sugerencias (espanol, zapoteco, pronunciacion, nombre_usuario, email)
                VALUES (?, ?, ?, ?, ?)";
        $db->query($sql, [$espanol, $zapoteco, $pron, $nombre, $email], 'sssss');
        $id = $db->lastInsertId();

        echo json_encode([
            'error'   => false,
            'mensaje' => '¡Gracias! Tu sugerencia fue enviada y será revisada.',
            'id'      => $id
        ], JSON_UNESCAPED_UNICODE);
        break;

    // ── ESTADÍSTICAS ──────────────────────────────────
    case 'estadisticas':
        $stats = [
            'total_palabras'    => $db->fetchOne("SELECT COUNT(*) as n FROM diccionario WHERE activo=1")['n'] ?? 0,
            'total_categorias'  => $db->fetchOne("SELECT COUNT(*) as n FROM categorias")['n'] ?? 0,
            'total_busquedas'   => $db->fetchOne("SELECT COUNT(*) as n FROM historial")['n'] ?? 0,
            'sugerencias_pend'  => $db->fetchOne("SELECT COUNT(*) as n FROM sugerencias WHERE estado='pendiente'")['n'] ?? 0,
            'terminos_populares'=> $db->fetchAll(
                "SELECT termino_buscado, COUNT(*) as veces FROM historial GROUP BY termino_buscado ORDER BY veces DESC LIMIT 5"
            ),
        ];
        echo json_encode(['error' => false, 'estadisticas' => $stats], JSON_UNESCAPED_UNICODE);
        break;

    default:
        echo json_encode([
            'error'   => false,
            'mensaje' => 'API Traductor Español-Zapoteco',
            'version' => '1.0',
            'acciones'=> ['traducir', 'categorias', 'por_categoria', 'aleatoria', 'populares', 'sugerir', 'estadisticas']
        ], JSON_UNESCAPED_UNICODE);
}
?>