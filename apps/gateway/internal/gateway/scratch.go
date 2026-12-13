package gateway

import "sync"

// Keep ordinary request containers, never request data. Large batches and maps
// are discarded so one unusually large request cannot inflate the pool.
const maxScratchMessages = 128
const maxScratchFields = 32

type enrichmentScratch struct {
	batch    messageBatch
	plans    []recipientPlan
	ids      []string
	channels []deliveryChannel
	fields   []string
}

var enrichmentPool = sync.Pool{New: func() any { return new(enrichmentScratch) }}

func clearObject[M ~map[string]V, V any](m M) M {
	if len(m) > maxScratchFields {
		return nil
	}
	clear(m)
	return m
}

func (s *enrichmentScratch) reset() {
	if cap(s.batch.messages) > maxScratchMessages || cap(s.plans) > maxScratchMessages || cap(s.channels) > maxScratchMessages {
		*s = enrichmentScratch{}
		return
	}
	s.batch.messages = s.batch.messages[:cap(s.batch.messages)]
	for i, m := range s.batch.messages {
		s.batch.messages[i] = clearObject(m)
	}
	s.batch.envelope = clearObject(s.batch.envelope)
	s.batch.bare = false
	s.batch.bulk = false
	s.plans = s.plans[:cap(s.plans)]
	for i := range s.plans {
		p := &s.plans[i]
		p.userID = ""
		clear(p.encoded[:cap(p.encoded)])
		if cap(p.encoded) > 1024 {
			p.encoded = nil
		} else {
			p.encoded = p.encoded[:0]
		}
		p.contact = clearObject(p.contact)
		clear(p.missing[:cap(p.missing)])
		p.missing = p.missing[:0]
	}
	clear(s.ids[:cap(s.ids)])
	s.ids = s.ids[:0]
	clear(s.channels[:cap(s.channels)])
	s.channels = s.channels[:0]
	clear(s.fields[:cap(s.fields)])
	s.fields = s.fields[:0]
}
