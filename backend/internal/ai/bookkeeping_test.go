package ai

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSuggestBookkeepingStructured(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/chat/completions" {
			t.Errorf("path %s", r.URL.Path)
		}
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
		}
		if body["response_format"] == nil {
			t.Error("missing structured output")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"choices": []any{map[string]any{"message": map[string]string{
			"content": `{"items":[{"mutation_id":1,"kind":"expense","debit_code":"6101","credit_code":"1102","reason":"Sewa operasional"}]}`,
		}}}})
	}))
	defer server.Close()
	o := OpenAI{APIKey: "test", BaseURL: server.URL, Model: "test"}
	items, err := o.SuggestBookkeeping(context.Background(), `{"banks":[{"id":1}]}`)
	if err != nil || len(items) != 1 || items[0].MutationID != 1 || items[0].DebitCode != "6101" {
		t.Fatalf("suggestions %+v %v", items, err)
	}
}
