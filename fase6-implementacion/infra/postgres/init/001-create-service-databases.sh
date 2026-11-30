#!/bin/sh
set -eu

psql \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=ON_ERROR_STOP=1 \
  --set=identity_password="$IDENTITY_DB_PASSWORD" \
  --set=people_password="$PEOPLE_DB_PASSWORD" \
  --set=academic_password="$ACADEMIC_DB_PASSWORD" <<'SQL'
CREATE ROLE sga_identity LOGIN PASSWORD :'identity_password';
CREATE ROLE sga_people LOGIN PASSWORD :'people_password';
CREATE ROLE sga_academic LOGIN PASSWORD :'academic_password';

CREATE DATABASE sga_identity OWNER sga_identity ENCODING 'UTF8';
CREATE DATABASE sga_people OWNER sga_people ENCODING 'UTF8';
CREATE DATABASE sga_academic OWNER sga_academic ENCODING 'UTF8';
SQL
