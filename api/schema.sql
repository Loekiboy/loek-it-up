-- =====================================================
-- Loek it Up — MySQL/MariaDB schema
-- Wordt automatisch uitgevoerd door api/install.php,
-- maar je kunt het ook in phpMyAdmin plakken.
-- =====================================================

CREATE TABLE IF NOT EXISTS users (
    id            CHAR(36)     NOT NULL PRIMARY KEY,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    DATETIME     NOT NULL,
    UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash CHAR(64)  NOT NULL PRIMARY KEY,
    user_id    CHAR(36)  NOT NULL,
    expires_at DATETIME  NOT NULL,
    created_at DATETIME  NOT NULL,
    KEY idx_tokens_user (user_id),
    CONSTRAINT fk_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS word_lists (
    id            CHAR(36)     NOT NULL PRIMARY KEY,
    user_id       CHAR(36)     NOT NULL,
    title         VARCHAR(255) NOT NULL DEFAULT '',
    lang_from     VARCHAR(64)  NULL,
    lang_to       VARCHAR(64)  NULL,
    subject       VARCHAR(64)  NULL,
    icon          VARCHAR(64)  NULL,
    words         LONGTEXT     NOT NULL,
    is_public     TINYINT(1)   NOT NULL DEFAULT 0,
    search_text   TEXT         NULL,
    status        VARCHAR(16)  NOT NULL DEFAULT 'not_started',
    progress_pct  INT          NOT NULL DEFAULT 0,
    total_correct INT          NOT NULL DEFAULT 0,
    total_wrong   INT          NOT NULL DEFAULT 0,
    last_studied  DATETIME     NULL,
    created_at    DATETIME     NOT NULL,
    updated_at    DATETIME     NOT NULL,
    KEY idx_lists_user (user_id, created_at),
    KEY idx_lists_public (is_public, updated_at),
    CONSTRAINT fk_lists_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shares (
    id         CHAR(36) NOT NULL PRIMARY KEY,
    data       LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    KEY idx_shares_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback (
    id          CHAR(36)     NOT NULL PRIMARY KEY,
    type        VARCHAR(16)  NOT NULL,
    subject     VARCHAR(150) NOT NULL,
    description TEXT         NOT NULL,
    email       VARCHAR(255) NULL,
    user_id     CHAR(36)     NULL,
    user_agent  VARCHAR(500) NULL,
    created_at  DATETIME     NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket       VARCHAR(100) NOT NULL PRIMARY KEY,
    hits         INT          NOT NULL,
    window_start INT          NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
