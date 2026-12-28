package main

import "testing"

func TestBuildMigrateURL(t *testing.T) {
	cases := []struct {
		name string
		in   string
		want string
	}{
		{
			name: "postgres_scheme_no_query",
			in:   "postgres://user:pass@localhost:5432/trainee",
			want: "pgx5://user:pass@localhost:5432/trainee?x-migrations-table=schema_migrations",
		},
		{
			name: "postgresql_scheme_with_query",
			in:   "postgresql://user:pass@localhost:5432/trainee?sslmode=disable",
			want: "pgx5://user:pass@localhost:5432/trainee?sslmode=disable&x-migrations-table=schema_migrations",
		},
		{
			name: "uppercase_scheme",
			in:   "POSTGRES://user:pass@db:5432/trainee?sslmode=require",
			want: "pgx5://user:pass@db:5432/trainee?sslmode=require&x-migrations-table=schema_migrations",
		},
		{
			name: "already_pgx5",
			in:   "pgx5://user:pass@db:5432/trainee",
			want: "pgx5://user:pass@db:5432/trainee?x-migrations-table=schema_migrations",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := buildMigrateURL(tc.in); got != tc.want {
				t.Fatalf("buildMigrateURL(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}
