// Package db menyimpan skema SQL yang ditanam ke biner (go:embed).
package db

import _ "embed"

// Schema adalah isi schema.sql, dijalankan setiap startup (semua IF NOT EXISTS).
//
//go:embed schema.sql
var Schema string

// Seed berisi template poster bawaan.
//
//go:embed seed.sql
var Seed string
