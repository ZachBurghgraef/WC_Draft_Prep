-- A database made by the API at 894e736, the last version without migrations.
BEGIN TRANSACTION;
CREATE TABLE battle_ticket (
	id INTEGER NOT NULL, 
	session_id INTEGER NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	expires_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(session_id) REFERENCES session (id), 
	UNIQUE (token_hash)
);
CREATE TABLE coach (
	id INTEGER NOT NULL, 
	discord_id_hash VARCHAR(64) NOT NULL, 
	discord_username VARCHAR(64) NOT NULL, 
	display_name VARCHAR(64) NOT NULL, 
	showdown_userid VARCHAR(18), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (discord_id_hash), 
	UNIQUE (showdown_userid)
);
INSERT INTO "coach" VALUES(1,'ce85e59ecfa9b611ed037cbf9eb6e61d6c3796ed4dd2a36411ff28e2a844f6cd','zach','Zach',NULL,'2026-12-24 18:04:55.152036');
CREATE TABLE coach_slot (
	id INTEGER NOT NULL, 
	league_id INTEGER NOT NULL, 
	label VARCHAR(64) NOT NULL, 
	is_admin BOOLEAN NOT NULL, 
	coach_id INTEGER, 
	claimed_at DATETIME, 
	PRIMARY KEY (id), 
	CONSTRAINT one_slot_per_coach_per_league UNIQUE (league_id, coach_id), 
	FOREIGN KEY(league_id) REFERENCES league (id), 
	FOREIGN KEY(coach_id) REFERENCES coach (id)
);
INSERT INTO "coach_slot" VALUES(1,1,'Admin',1,1,'2026-12-24 18:04:55.152036');
CREATE TABLE invite (
	id INTEGER NOT NULL, 
	slot_id INTEGER NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	created_at DATETIME NOT NULL, 
	expires_at DATETIME NOT NULL, 
	used_at DATETIME, 
	revoked_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(slot_id) REFERENCES coach_slot (id), 
	UNIQUE (token_hash)
);
INSERT INTO "invite" VALUES(1,1,'cdcfe0bb443add966893a34dc8b7d03c92f12babe22af8e57cd9f51d2107e72f','2026-12-24 18:04:55.143071','2026-12-31 18:04:55.143071','2026-12-24 18:04:55.152036',NULL);
CREATE TABLE league (
	id INTEGER NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
);
INSERT INTO "league" VALUES(1,'WC Draft League','2026-12-24 18:04:55.139223');
CREATE TABLE session (
	id INTEGER NOT NULL, 
	coach_id INTEGER NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	created_at DATETIME NOT NULL, 
	expires_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(coach_id) REFERENCES coach (id), 
	UNIQUE (token_hash)
);
INSERT INTO "session" VALUES(1,1,'4040e84da6cd801abe6903e50018f53e886cb8efb0a72f574712e7b952398997','2026-12-24 18:04:55.154162','2027-01-23 18:04:55.154162');
CREATE TABLE showdown_link_request (
	id INTEGER NOT NULL, 
	coach_id INTEGER NOT NULL, 
	showdown_userid VARCHAR(18) NOT NULL, 
	code_hash VARCHAR(64) NOT NULL, 
	created_at DATETIME NOT NULL, 
	expires_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(coach_id) REFERENCES coach (id)
);
COMMIT;
