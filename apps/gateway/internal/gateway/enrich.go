package gateway

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/hamidrezakks/convey/apps/gateway/internal/customer"
	json "github.com/hamidrezakks/convey/apps/gateway/internal/jsoncodec"
)

type recipientPlan struct {
	userID  string
	contact customer.Recipients
	missing []string
	encoded []byte
}

// enrich validates the full batch before lookup, deduplicates IDs, and only fills
// absent recipient fields. Unknown message fields remain losslessly encoded.
func enrich(ctx context.Context, resolver customer.Resolver, scope customer.Scope, body []byte, bulk bool) ([]byte, error) {
	scratch := enrichmentPool.Get().(*enrichmentScratch)
	defer func() { scratch.reset(); enrichmentPool.Put(scratch) }()
	batch, err := scratch.decodeMessages(body, bulk)
	if err != nil {
		return nil, err
	}
	plans, ids, err := scratch.prepareRecipients(scope, batch.messages)
	if err != nil {
		return nil, err
	}
	resolved, err := resolveRecipients(ctx, resolver, scope, ids)
	if err != nil {
		return nil, err
	}
	if err := mergeRecipients(batch.messages, plans, resolved); err != nil {
		return nil, err
	}
	return batch.encode()
}

func (s *enrichmentScratch) prepareRecipients(scope customer.Scope, messages []object) ([]recipientPlan, []string, error) {
	if cap(s.plans) < len(messages) {
		s.plans = make([]recipientPlan, len(messages))
	}
	s.plans = s.plans[:len(messages)]
	plans := s.plans
	ids := s.ids[:0]
	defer func() { s.ids = ids }()
	seen := map[string]bool{}
	for i, m := range messages {
		if m == nil {
			return nil, nil, invalid("invalid message")
		}
		team := str(m["team"])
		if team != "" && team != scope.Team {
			return nil, nil, &failure{403, "FORBIDDEN", "message team does not match credential"}
		}
		if team == "" {
			m["team"], _ = json.Marshal(scope.Team)
		}
		id := str(m["userId"])
		if strings.TrimSpace(id) == "" || len(id) > 512 {
			return nil, nil, invalid("userId is required and must be at most 512 bytes")
		}
		plans[i].userID = id
		if str(m["idempotencyKey"]) == "" {
			return nil, nil, invalid("idempotencyKey is required")
		}
		if present(m["recipients"]) {
			if json.Unmarshal(m["recipients"], &plans[i].contact) != nil || plans[i].contact == nil {
				return nil, nil, invalid("recipients must be an object")
			}
		} else if plans[i].contact == nil {
			plans[i].contact = customer.Recipients{}
		}
		fs, err := s.required(m)
		if err != nil {
			return nil, nil, invalid(err.Error())
		}
		for _, f := range fs {
			if !present(plans[i].contact[f]) {
				plans[i].missing = append(plans[i].missing, f)
			}
		}
		if len(plans[i].missing) > 0 && !seen[id] {
			ids = append(ids, id)
			seen[id] = true
		}
	}
	return plans, ids, nil
}

func resolveRecipients(ctx context.Context, resolver customer.Resolver, scope customer.Scope, ids []string) (map[string]customer.Recipients, error) {
	var resolved map[string]customer.Recipients
	if len(ids) > 0 {
		var err error
		resolved, err = resolver.Resolve(ctx, scope, ids)
		if err != nil {
			if errors.Is(err, customer.ErrBusy) || errors.Is(err, customer.ErrClosed) {
				return nil, &failure{503, "CUSTOMER_BUSY", "customer lookup capacity unavailable"}
			}
			if errors.Is(err, customer.ErrNotFound) {
				return nil, &failure{422, "RECIPIENT_NOT_FOUND", "customer could not be resolved"}
			}
			return nil, &failure{502, "CUSTOMER_UNAVAILABLE", "customer lookup failed"}
		}
	}
	return resolved, nil
}

func mergeRecipients(messages []object, plans []recipientPlan, resolved map[string]customer.Recipients) error {
	for i, m := range messages {
		for _, f := range plans[i].missing {
			v := resolved[plans[i].userID][f]
			if !validRecipient(f, v) {
				return &failure{422, "RECIPIENT_MISSING", fmt.Sprintf("customer has no usable %s", f)}
			}
			plans[i].contact[f] = v
		}
		if err := json.MarshalInto(&plans[i].encoded, plans[i].contact); err != nil {
			return invalid("invalid recipient JSON")
		}
		m["recipients"] = plans[i].encoded
	}
	return nil
}
