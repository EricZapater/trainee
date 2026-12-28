package jobs

import (
	"context"
	"sync/atomic"
	"testing"
	"time"
)

func TestWorkerPoolExecutesTasksAndDrainsOnShutdown(t *testing.T) {
	p := NewWorkerPool(4, 16)
	var count atomic.Int32
	const total = 20
	for i := 0; i < total; i++ {
		if !p.Submit("inc", func() {
			time.Sleep(5 * time.Millisecond)
			count.Add(1)
		}) {
			t.Fatalf("expected Submit to succeed for task %d", i)
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := p.Shutdown(ctx); err != nil {
		t.Fatalf("Shutdown returned error: %v", err)
	}
	if got := count.Load(); got != total {
		t.Fatalf("expected %d completed tasks, got %d", total, got)
	}
}

func TestWorkerPoolRecoversFromPanic(t *testing.T) {
	p := NewWorkerPool(2, 4)
	var ran atomic.Bool
	p.Submit("panic-task", func() {
		panic("boom")
	})
	p.Submit("after-panic", func() {
		ran.Store(true)
	})

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := p.Shutdown(ctx); err != nil {
		t.Fatalf("Shutdown returned error: %v", err)
	}
	if !ran.Load() {
		t.Fatalf("expected task after panic to still execute")
	}
}

func TestWorkerPoolRejectsAfterShutdown(t *testing.T) {
	p := NewWorkerPool(1, 2)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if err := p.Shutdown(ctx); err != nil {
		t.Fatalf("Shutdown returned error: %v", err)
	}
	if p.Submit("late", func() {}) {
		t.Fatalf("expected Submit to return false after Shutdown")
	}
}
