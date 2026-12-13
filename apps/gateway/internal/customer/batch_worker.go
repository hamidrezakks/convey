package customer

import (
	"context"
	"errors"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
	"sync"
	"time"
)

// scratch is only owned by one worker. Clear all reference-bearing storage on
// return; returned recipient maps/JSON are copied and never alias this pool.
type scratch struct {
	ids      []string
	seen     map[string]struct{}
	contacts map[string]Recipients
	failures map[string]error
}

var scratchPool = sync.Pool{New: func() any {
	return &scratch{ids: make([]string, 0, BatchUsers), seen: make(map[string]struct{}), contacts: make(map[string]Recipients), failures: make(map[string]error)}
}}

func (b *Batcher) execute(group *batch) {
	s := scratchPool.Get().(*scratch)
	defer func() {
		large := len(s.ids) > 500
		clear(s.ids)
		s.ids = s.ids[:0]
		clear(s.seen)
		clear(s.contacts)
		clear(s.failures)
		if !large {
			scratchPool.Put(s)
		}
	}()
	deadline := time.Now()
	for _, r := range group.requests {
		if r.ctx.Err() != nil {
			continue
		}
		d := time.Now().Add(15 * time.Second)
		if v, ok := r.ctx.Deadline(); ok && v.Before(d) {
			d = v
		}
		if d.After(deadline) {
			deadline = d
		}
		for _, id := range r.ids {
			if _, ok := s.seen[id]; !ok {
				s.seen[id] = struct{}{}
				s.ids = append(s.ids, id)
			}
		}
	}
	// A shorter-lived caller must not cancel its neighbours' lookup. The shared
	// operation uses the latest live deadline, capped at the gateway's 15 seconds.
	ctx, cancel := context.WithDeadline(context.Background(), deadline)
	defer cancel()
	recordChunk := func(ids []string, contacts map[string]Recipients, err error) {
		for _, id := range ids {
			if err != nil && !errors.Is(err, ErrNotFound) {
				s.failures[id] = err
				continue
			}
			if contact := contacts[id]; contact != nil {
				s.contacts[id] = contact
			} else {
				s.failures[id] = ErrNotFound
			}
		}
	}
	if len(s.ids) <= BatchUsers {
		if len(s.ids) > 0 {
			b.sem <- struct{}{}
			contacts, err := b.resolver.Resolve(ctx, group.scope, s.ids)
			<-b.sem
			recordChunk(s.ids, contacts, err)
		}
	} else {
		type chunkResult struct {
			ids      []string
			contacts map[string]Recipients
			err      error
		}
		numChunks := (len(s.ids) + BatchUsers - 1) / BatchUsers
		results := make([]chunkResult, numChunks)
		var wg sync.WaitGroup
		for idx := range numChunks {
			start := idx * BatchUsers
			ids := s.ids[start:min(start+BatchUsers, len(s.ids))]
			results[idx].ids = ids
			wg.Go(func() {
				b.sem <- struct{}{}
				contacts, err := b.resolver.Resolve(ctx, group.scope, ids)
				<-b.sem
				results[idx].contacts = contacts
				results[idx].err = err
			})
		}
		wg.Wait()
		for _, res := range results {
			recordChunk(res.ids, res.contacts, res.err)
		}
	}
	for _, r := range group.requests {
		answer := result{err: r.ctx.Err()}
		if answer.err == nil {
			answer.recipients = make(map[string]Recipients, len(r.ids))
			for _, id := range r.ids {
				if err := s.failures[id]; err != nil {
					answer.err = err
					answer.recipients = nil
					break
				}
				contact := make(Recipients, len(s.contacts[id]))
				for key, value := range s.contacts[id] {
					contact[key] = append(json.RawMessage(nil), value...)
				}
				answer.recipients[id] = contact
			}
		}
		r.reply <- answer
		<-b.slots
	}
}
