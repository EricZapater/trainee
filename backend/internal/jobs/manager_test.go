package jobs

import (
	"context"
	"sync"
	"testing"

	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type mockSettingsStore struct {
	store.Store
}

func (m *mockSettingsStore) GetSystemSetting(_ context.Context, _ string) ([]byte, error) {
	return []byte(`{"time":"06:30","days":[1,3,5],"enabled":true}`), nil
}

func TestBuildCronExpression(t *testing.T) {
	cfg := models.CronConfig{Time: "06:05", Days: []int{1, 3, 5}, Enabled: true}
	if got := buildCronExpression(cfg); got != "5 6 * * 1,3,5" {
		t.Fatalf("got %q, want %q", got, "5 6 * * 1,3,5")
	}
}

func TestJobManagerConcurrentReloads(t *testing.T) {
	jm := NewJobManager(&mockSettingsStore{}, nil, "test-secret")
	if err := jm.Start(); err != nil {
		t.Fatalf("Start failed: %v", err)
	}

	var wg sync.WaitGroup
	for i := 0; i < 10; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			_ = jm.ReloadWeekGenerator()
		}()
		go func() {
			defer wg.Done()
			_ = jm.ReloadReminderCron()
		}()
	}
	wg.Wait()
	jm.Stop()
}
