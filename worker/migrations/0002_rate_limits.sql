CREATE TABLE rate_limits (
    iphash       TEXT     NOT NULL  PRIMARY KEY,
    window_start INTEGER  NOT NULL,
    count        INTEGER  NOT NULL
);

CREATE INDEX idx_rate_limits ON rate_limits(iphash, window_start, count);
CREATE INDEX idx_rate_limits_iphash ON rate_limits(iphash);
CREATE INDEX idx_rate_limits_window_start ON rate_limits(window_start);