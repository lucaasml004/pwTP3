-- =======================================================
-- SCRIPT DE CRIAÇÃO DA BASE DE DADOS PARA A CARTEIRA DE AÇÕES
-- =======================================================
-- Este script cria a tabela necessária para armazenar a carteira.
-- A tabela será criada na base de dados 'ipca_gestao' (já existente no XAMPP).

USE ipca_gestao;

-- Remover a tabela se já existir (para efeitos de reinstalação limpa)
DROP TABLE IF EXISTS portfolio_stocks;

-- Criar a tabela 'portfolio_stocks'
CREATE TABLE portfolio_stocks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticker VARCHAR(10) NOT NULL UNIQUE,
    empresa VARCHAR(100) NOT NULL,
    data_compra DATE NOT NULL,
    quantidade INT NOT NULL,
    preco_compra DECIMAL(10,2) NOT NULL,
    preco_simulado DECIMAL(10,2) NULL,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Inserir os dados de demonstração iniciais conforme o enunciado do TP
INSERT INTO portfolio_stocks (ticker, empresa, data_compra, quantidade, preco_compra, preco_simulado) VALUES
('MSFT', 'Microsoft', '2026-03-01', 20, 320.00, 330.00),
('TSLA', 'TESLA', '2026-03-20', 50, 220.00, 224.00);

-- Verificar se os dados foram inseridos
SELECT * FROM portfolio_stocks;
