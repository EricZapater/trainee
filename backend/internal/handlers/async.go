package handlers

import "log"

// AsyncRunner encapsula l'execució de tasques en segon pla (satisfet per *jobs.WorkerPool).
type AsyncRunner interface {
	Submit(name string, fn func()) bool
}

func submitAsync(runner AsyncRunner, name string, fn func()) {
	if runner != nil {
		runner.Submit(name, fn)
		return
	}
	go func() {
		defer func() {
			if r := recover(); r != nil {
				log.Printf("[async-fallback] panic en tasca %s: %v", name, r)
			}
		}()
		fn()
	}()
}
