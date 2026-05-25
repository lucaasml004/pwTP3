<?php
// ============================================================================
// API REST - PORTFOLIO DE AÇÕES
// ============================================================================
// Este ficheiro gere as operações de base de dados e cotações em tempo real.
// É executado no XAMPP e expõe endpoints REST para o Angular.

// Ativar CORS para permitir chamadas do Angular em desenvolvimento (porta 4200)
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Content-Type: application/json; charset=UTF-8");

// Tratar pedidos OPTIONS (Preflight)
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// --- CONEXÃO À BASE DE DADOS ---
$pdo = null;

// Tentar incluir a configuração existente do XAMPP (nível raiz de tp3)
$configPath = __DIR__ . '/../../config.php';
if (file_exists($configPath)) {
    try {
        require_once $configPath;
        // $pdo já vem configurado do config.php
    } catch (Exception $e) {
        // Ignora e tenta a ligação padrão caso falhe
    }
}

// Ligação de fallback se o $pdo não foi definido
if (!$pdo) {
    $host = 'localhost';
    $db   = 'ipca_gestao';
    $user = 'root';
    $pass = '';
    $charset = 'utf8mb4';
    $dsn = "mysql:host=$host;dbname=$db;charset=$charset";
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];
    try {
        $pdo = new PDO($dsn, $user, $pass, $options);
    } catch (PDOException $e) {
        echo json_encode([
            "success" => false,
            "error" => "Falha na conexão à Base de Dados: " . $e->getMessage()
        ]);
        exit();
    }
}

// --- INICIALIZAÇÃO DA TABELA ---
try {
    // Criar a tabela portfolio_stocks se não existir
    $sql_create = "CREATE TABLE IF NOT EXISTS portfolio_stocks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        ticker VARCHAR(10) NOT NULL UNIQUE,
        empresa VARCHAR(100) NOT NULL,
        data_compra DATE NOT NULL,
        quantidade INT NOT NULL,
        preco_compra DECIMAL(10,2) NOT NULL,
        preco_simulado DECIMAL(10,2) NULL,
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";
    $pdo->exec($sql_create);

    // Inserir os dados de demonstração iniciais se a tabela estiver vazia
    $stmt = $pdo->query("SELECT COUNT(*) FROM portfolio_stocks");
    if ($stmt->fetchColumn() == 0) {
        $pdo->exec("INSERT INTO portfolio_stocks (ticker, empresa, data_compra, quantidade, preco_compra, preco_simulado) VALUES
            ('MSFT', 'Microsoft', '2026-03-01', 20, 320.00, 330.00),
            ('TSLA', 'TESLA', '2026-03-20', 50, 220.00, 224.00)");
    }
} catch (PDOException $e) {
    echo json_encode(["success" => false, "error" => "Erro ao inicializar tabelas: " . $e->getMessage()]);
    exit();
}

// --- ROTEAMENTO DO PEDIDO REST ---
$method = $_SERVER['REQUEST_METHOD'];
$pathInfo = isset($_SERVER['PATH_INFO']) ? $_SERVER['PATH_INFO'] : (isset($_SERVER['ORIG_PATH_INFO']) ? $_SERVER['ORIG_PATH_INFO'] : '');
$requestUri = $_SERVER['REQUEST_URI'];

// Analisar a rota
$route = '';
if (!empty($pathInfo)) {
    $route = trim($pathInfo, '/');
} else {
    // Tentar decifrar da query string ou do request_uri
    $parts = explode('api.php', $requestUri);
    if (count($parts) > 1) {
        $subparts = explode('?', $parts[1]);
        $route = trim($subparts[0], '/');
    }
}

// Fallback caso não haja rota específica (para GET)
if (empty($route)) {
    $route = 'stocks';
}

switch ($route) {
    case 'stocks':
        handleStocks($method, $pdo);
        break;
        
    case 'import':
        if ($method === 'POST') {
            handleImport($pdo);
        } else {
            sendError("Método não permitido para esta rota.", 405);
        }
        break;

    case 'quotes':
        if ($method === 'GET') {
            handleQuotes($pdo);
        } else {
            sendError("Método não permitido para esta rota.", 405);
        }
        break;

    default:
        sendError("Rota não encontrada: " . $route, 404);
        break;
}

// --- CONTROLADORES DAS ROTAS ---

// 1. Operações CRUD de Ações (/stocks)
function handleStocks($method, $pdo) {
    switch ($method) {
        case 'GET':
            try {
                $stmt = $pdo->query("SELECT * FROM portfolio_stocks ORDER BY ticker ASC");
                $stocks = $stmt->fetchAll();
                
                // Garantir conversão de tipos numéricos
                foreach ($stocks as &$s) {
                    $s['id'] = (int)$s['id'];
                    $s['quantidade'] = (int)$s['quantidade'];
                    $s['preco_compra'] = (float)$s['preco_compra'];
                    $s['preco_simulado'] = $s['preco_simulado'] !== null ? (float)$s['preco_simulado'] : null;
                }
                
                echo json_encode($stocks);
            } catch (PDOException $e) {
                sendError("Erro ao ler ações: " . $e->getMessage());
            }
            break;

        case 'POST':
            $data = getJsonInput();
            if (!$data || empty($data['ticker']) || empty($data['empresa']) || empty($data['data_compra']) || !isset($data['quantidade']) || !isset($data['preco_compra'])) {
                sendError("Dados incompletos.", 400);
            }

            try {
                $sql = "INSERT INTO portfolio_stocks (ticker, empresa, data_compra, quantidade, preco_compra, preco_simulado) 
                        VALUES (:ticker, :empresa, :data_compra, :quantidade, :preco_compra, :preco_simulado)
                        ON DUPLICATE KEY UPDATE 
                        empresa = :empresa2, 
                        data_compra = :data_compra2, 
                        quantidade = :quantidade2, 
                        preco_compra = :preco_compra2,
                        preco_simulado = :preco_simulado2";
                
                $stmt = $pdo->prepare($sql);
                
                $precoSimulado = isset($data['preco_simulado']) ? $data['preco_simulado'] : $data['preco_compra'];
                
                $stmt->execute([
                    ':ticker' => strtoupper($data['ticker']),
                    ':empresa' => $data['empresa'],
                    ':data_compra' => $data['data_compra'],
                    ':quantidade' => $data['quantidade'],
                    ':preco_compra' => $data['preco_compra'],
                    ':preco_simulado' => $precoSimulado,
                    ':empresa2' => $data['empresa'],
                    ':data_compra2' => $data['data_compra'],
                    ':quantidade2' => $data['quantidade'],
                    ':preco_compra2' => $data['preco_compra'],
                    ':preco_simulado2' => $precoSimulado
                ]);
                
                $id = $pdo->lastInsertId();
                echo json_encode(["success" => true, "message" => "Ação guardada com sucesso!", "id" => $id]);
            } catch (PDOException $e) {
                sendError("Erro ao guardar ação: " . $e->getMessage());
            }
            break;

        case 'PUT':
            $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
            if (!$id) {
                sendError("ID não fornecido.", 400);
            }

            $data = getJsonInput();
            if (!$data) {
                sendError("Dados inválidos.", 400);
            }

            try {
                // Verificar se a ação existe
                $stmt = $pdo->prepare("SELECT * FROM portfolio_stocks WHERE id = ?");
                $stmt->execute([$id]);
                $stock = $stmt->fetch();
                if (!$stock) {
                    sendError("Ação não encontrada.", 404);
                }

                // Campos permitidos a atualizar
                $ticker = isset($data['ticker']) ? strtoupper($data['ticker']) : $stock['ticker'];
                $empresa = isset($data['empresa']) ? $data['empresa'] : $stock['empresa'];
                $data_compra = isset($data['data_compra']) ? $data['data_compra'] : $stock['data_compra'];
                $quantidade = isset($data['quantidade']) ? (int)$data['quantidade'] : (int)$stock['quantidade'];
                $preco_compra = isset($data['preco_compra']) ? (float)$data['preco_compra'] : (float)$stock['preco_compra'];
                $preco_simulado = isset($data['preco_simulado']) ? (float)$data['preco_simulado'] : ($stock['preco_simulado'] !== null ? (float)$stock['preco_simulado'] : null);

                $sql = "UPDATE portfolio_stocks 
                        SET ticker = :ticker, empresa = :empresa, data_compra = :data_compra, 
                            quantidade = :quantidade, preco_compra = :preco_compra, preco_simulado = :preco_simulado 
                        WHERE id = :id";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([
                    ':ticker' => $ticker,
                    ':empresa' => $empresa,
                    ':data_compra' => $data_compra,
                    ':quantidade' => $quantidade,
                    ':preco_compra' => $preco_compra,
                    ':preco_simulado' => $preco_simulado,
                    ':id' => $id
                ]);

                echo json_encode(["success" => true, "message" => "Ação atualizada com sucesso!"]);
            } catch (PDOException $e) {
                sendError("Erro ao atualizar ação: " . $e->getMessage());
            }
            break;

        case 'DELETE':
            $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
            if (!$id) {
                sendError("ID não fornecido.", 400);
            }

            try {
                $stmt = $pdo->prepare("DELETE FROM portfolio_stocks WHERE id = ?");
                $stmt->execute([$id]);
                echo json_encode(["success" => true, "message" => "Ação eliminada com sucesso!"]);
            } catch (PDOException $e) {
                sendError("Erro ao eliminar ação: " . $e->getMessage());
            }
            break;

        default:
            sendError("Método não suportado.", 405);
            break;
    }
}

// 2. Importação JSON (/import)
function handleImport($pdo) {
    $data = getJsonInput();
    if (!is_array($data)) {
        sendError("Ficheiro JSON deve conter uma lista de ações.", 400);
    }

    try {
        $pdo->beginTransaction();
        
        // Limpar a tabela antes de importar os novos dados
        $pdo->exec("DELETE FROM portfolio_stocks");
        
        $sql = "INSERT INTO portfolio_stocks (ticker, empresa, data_compra, quantidade, preco_compra, preco_simulado) 
                VALUES (:ticker, :empresa, :data_compra, :quantidade, :preco_compra, :preco_simulado)";
        $stmt = $pdo->prepare($sql);
        
        $importedCount = 0;
        foreach ($data as $item) {
            if (empty($item['ticker']) || empty($item['empresa']) || empty($item['data_compra']) || !isset($item['quantidade']) || !isset($item['preco_compra'])) {
                continue; // salta itens malformados
            }
            
            // Aceita formato de data português (d/m/aaaa) ou (d-m-aaaa) e converte para yyyy-mm-dd
            $dateStr = $item['data_compra'];
            $formattedDate = convertPortugueseDateToSql($dateStr);

            $precoSimulado = isset($item['preco_simulado']) ? (float)$item['preco_simulado'] : (isset($item['cotacao_dia']) ? (float)$item['cotacao_dia'] : (float)$item['preco_compra']);
            
            $stmt->execute([
                ':ticker' => strtoupper($item['ticker']),
                ':empresa' => $item['empresa'],
                ':data_compra' => $formattedDate,
                ':quantidade' => (int)$item['quantidade'],
                ':preco_compra' => (float)$item['preco_compra'],
                ':preco_simulado' => $precoSimulado
            ]);
            $importedCount++;
        }
        
        $pdo->commit();
        echo json_encode(["success" => true, "message" => "Importados $importedCount registos com sucesso!"]);
    } catch (Exception $e) {
        $pdo->rollBack();
        sendError("Erro ao importar JSON: " . $e->getMessage());
    }
}

// 3. Obtenção de cotações em tempo real (/quotes)
function handleQuotes($pdo) {
    $provider = isset($_GET['provider']) ? $_GET['provider'] : 'simulated';
    $apiKey = isset($_GET['key']) ? $_GET['key'] : '';

    try {
        // Obter todos os tickers registados
        $stmt = $pdo->query("SELECT id, ticker, preco_simulado, preco_compra FROM portfolio_stocks");
        $stocks = $stmt->fetchAll();
        
        $quotes = [];

        foreach ($stocks as $stock) {
            $ticker = strtoupper($stock['ticker']);
            $currentPrice = null;
            $errorMsg = null;
            
            if ($provider === 'finnhub' && !empty($apiKey)) {
                $url = "https://finnhub.io/api/v1/quote?symbol={$ticker}&token={$apiKey}";
                $response = fetchUrlWithCurl($url);
                if ($response) {
                    $json = json_decode($response, true);
                    if (isset($json['c']) && $json['c'] > 0) {
                        $currentPrice = (float)$json['c'];
                    } else {
                        $errorMsg = "Sem cotação da API";
                    }
                } else {
                    $errorMsg = "Falha na chamada cURL";
                }
            } 
            elseif ($provider === 'alphavantage' && !empty($apiKey)) {
                $url = "https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol={$ticker}&apikey={$apiKey}";
                $response = fetchUrlWithCurl($url);
                if ($response) {
                    $json = json_decode($response, true);
                    if (isset($json['Global Quote']['05. price'])) {
                        $currentPrice = (float)$json['Global Quote']['05. price'];
                    } else {
                        $errorMsg = isset($json['Note']) ? "Limite de chamadas API" : "Simbolo inválido ou erro de API";
                    }
                } else {
                    $errorMsg = "Falha na chamada cURL";
                }
            }

            // Fallback para preço simulado ou preço de compra se tudo falhar ou se for o modo simulado
            if ($currentPrice === null) {
                if ($stock['preco_simulado'] !== null) {
                    $currentPrice = (float)$stock['preco_simulado'];
                } else {
                    $currentPrice = (float)$stock['preco_compra'];
                }
                $usingFallback = true;
            } else {
                $usingFallback = false;
                
                // Opcional: Atualizar o preco_simulado na base de dados com a cotação real obtida 
                // para manter cache/histórico local atualizado
                $updateStmt = $pdo->prepare("UPDATE portfolio_stocks SET preco_simulado = ? WHERE id = ?");
                $updateStmt->execute([$currentPrice, (int)$stock['id']]);
            }

            $quotes[$ticker] = [
                "price" => $currentPrice,
                "fallback" => $usingFallback,
                "error" => $errorMsg
            ];
        }

        echo json_encode([
            "success" => true,
            "provider" => $provider,
            "quotes" => $quotes
        ]);

    } catch (PDOException $e) {
        sendError("Erro de BD ao obter cotações: " . $e->getMessage());
    }
}

// --- FUNÇÕES AUXILIARES ---

function getJsonInput() {
    $input = file_get_contents('php://input');
    return json_decode($input, true);
}

function sendError($message, $code = 500) {
    http_response_code($code);
    echo json_encode(["success" => false, "error" => $message]);
    exit();
}

function fetchUrlWithCurl($url) {
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    // Definir User-Agent para evitar bloqueios de alguns servidores
    curl_setopt($ch, CURLOPT_USERAGENT, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) StockPortfolioApp/1.0');
    // Ignorar SSL se necessário (útil no XAMPP local)
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    
    $output = curl_exec($ch);
    curl_close($ch);
    return $output;
}

function convertPortugueseDateToSql($dateStr) {
    // Normalizar separadores
    $dateStr = str_replace(['/', '.'], '-', $dateStr);
    $parts = explode('-', $dateStr);
    
    if (count($parts) === 3) {
        // Se a data já estiver no formato yyyy-mm-dd
        if (strlen($parts[0]) === 4) {
            return $dateStr;
        }
        
        // Se for d-m-yyyy, rearranja para yyyy-mm-dd
        $day = str_pad($parts[0], 2, '0', STR_PAD_LEFT);
        $month = str_pad($parts[1], 2, '0', STR_PAD_LEFT);
        $year = $parts[2];
        
        return "{$year}-{$month}-{$day}";
    }
    
    // Fallback para a data atual se não conseguir decifrar
    return date('Y-m-d');
}
?>
