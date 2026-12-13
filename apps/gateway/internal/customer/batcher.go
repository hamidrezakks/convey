package customer

import (
	"context"
	"errors"
	"sync"
	"time"
)

var ErrBusy = errors.New("customer lookup queue full")
var ErrClosed = errors.New("customer lookup batcher closed")

const BatchRequests = 100
const BatchUsers = 100
const BatchCapacity = 1024
const BatchWorkers = 8
const BatchWait = 300 * time.Millisecond

type result struct {
	recipients map[string]Recipients
	err        error
}
type lookup struct {
	ctx   context.Context
	ids   []string
	reply chan result
}
type batch struct {
	scope    Scope
	requests []*lookup
	users    map[string]struct{}
	timer    *time.Timer
}

// Batcher coalesces lookups within the same verified scope. Admission covers queued
// AND running work, preventing slow dependencies from growing queues without bound.
// It retains no contacts across batches. Call Close after draining the HTTP server.
type Batcher struct {
	resolver Resolver
	wait     time.Duration
	mu       sync.Mutex
	pending  map[Scope]*batch
	closed   bool
	slots    chan struct{}
	sem      chan struct{}
	jobs     chan *batch
	workers  sync.WaitGroup
	done     chan struct{}
}

func NewBatcher(resolver Resolver, wait time.Duration) *Batcher {
	b := &Batcher{
		resolver: resolver,
		wait:     wait,
		pending:  make(map[Scope]*batch),
		slots:    make(chan struct{}, BatchCapacity),
		sem:      make(chan struct{}, BatchWorkers),
		jobs:     make(chan *batch, BatchCapacity),
		done:     make(chan struct{}),
	}
	for range BatchWorkers {
		b.workers.Go(func() {
			for job := range b.jobs {
				b.execute(job)
			}
		})
	}
	return b
}
func (b *Batcher) Resolve(ctx context.Context, scope Scope, ids []string) (map[string]Recipients, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(ids) == 0 {
		return map[string]Recipients{}, nil
	}
	if len(ids) > 500 {
		return nil, ErrBusy
	}
	select {
	case b.slots <- struct{}{}:
	default:
		return nil, ErrBusy
	}
	r := &lookup{ctx: ctx, ids: append([]string(nil), ids...), reply: make(chan result, 1)}
	if b.wait <= 0 || len(ids) >= BatchUsers {
		b.mu.Lock()
		if b.closed {
			b.mu.Unlock()
			<-b.slots
			return nil, ErrClosed
		}
		b.jobs <- &batch{scope: scope, requests: []*lookup{r}}
		b.mu.Unlock()
		select {
		case answer := <-r.reply:
			return answer.recipients, answer.err
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	b.mu.Lock()
	if b.closed {
		b.mu.Unlock()
		<-b.slots
		return nil, ErrClosed
	}
	group := b.pending[scope]
	if group == nil {
		group = &batch{scope: scope, users: make(map[string]struct{})}
		b.pending[scope] = group
		group.timer = time.AfterFunc(b.wait, func() { b.mu.Lock(); defer b.mu.Unlock(); b.flush(group) })
	}
	group.requests = append(group.requests, r)
	for _, id := range ids {
		group.users[id] = struct{}{}
	}
	if len(group.requests) >= BatchRequests || len(group.users) >= BatchUsers {
		b.flush(group)
	}
	b.mu.Unlock()
	select {
	case answer := <-r.reply:
		return answer.recipients, answer.err
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// Caller holds mu. Every queued batch owns at least one admission slot, so the
// queue cannot fill while this batch is pending; sending never blocks the timer.
func (b *Batcher) flush(group *batch) {
	if b.pending[group.scope] != group {
		return
	}
	delete(b.pending, group.scope)
	group.timer.Stop()
	b.jobs <- group
}

func (b *Batcher) Close(ctx context.Context) error {
	b.mu.Lock()
	if !b.closed {
		b.closed = true
		for _, group := range b.pending {
			b.flush(group)
		}
		close(b.jobs)
		go func() { b.workers.Wait(); close(b.done) }()
	}
	b.mu.Unlock()
	select {
	case <-b.done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
