<?php
// ============================================
// CONFIGURACIÓN DE BASE DE DATOS
// ============================================

define('DB_HOST', 'localhost');
define('DB_USER', 'root');        // Cambia por tu usuario
define('DB_PASS', '');            // Cambia por tu contraseña
define('DB_NAME', 'traductor_zapoteco');
define('DB_CHARSET', 'utf8mb4');

class Database {
    private static $instance = null;
    private $connection;

    private function __construct() {
        $this->connection = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME);
        
        if ($this->connection->connect_error) {
            http_response_code(500);
            die(json_encode([
                'error' => true,
                'mensaje' => 'Error de conexión a la base de datos: ' . $this->connection->connect_error
            ]));
        }
        
        $this->connection->set_charset(DB_CHARSET);
    }

    public static function getInstance(): Database {
        if (self::$instance === null) {
            self::$instance = new Database();
        }
        return self::$instance;
    }

    public function getConnection(): mysqli {
        return $this->connection;
    }

    public function query(string $sql, array $params = [], string $types = ''): mysqli_result|bool {
        if (empty($params)) {
            return $this->connection->query($sql);
        }

        $stmt = $this->connection->prepare($sql);
        if (!$stmt) {
            return false;
        }

        if (!empty($types) && !empty($params)) {
            $stmt->bind_param($types, ...$params);
        }

        $stmt->execute();
        return $stmt->get_result();
    }

    public function fetchAll(string $sql, array $params = [], string $types = ''): array {
        $result = $this->query($sql, $params, $types);
        if (!$result) return [];
        $rows = [];
        while ($row = $result->fetch_assoc()) {
            $rows[] = $row;
        }
        return $rows;
    }

    public function fetchOne(string $sql, array $params = [], string $types = ''): ?array {
        $result = $this->query($sql, $params, $types);
        if (!$result) return null;
        return $result->fetch_assoc() ?: null;
    }

    public function lastInsertId(): int {
        return $this->connection->insert_id;
    }

    public function escape(string $value): string {
        return $this->connection->real_escape_string($value);
    }
}
?>