package handlers

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"trainee-backend/internal/middleware"
	"trainee-backend/internal/models"
	"trainee-backend/internal/store"
)

type mockFeedbackStore struct {
	store.Store
	tickets []models.FeedbackTicket
	users   map[string]*models.Usuari
}

func (m *mockFeedbackStore) ListFeedbackTickets(_ context.Context) ([]models.FeedbackTicket, error) {
	return m.tickets, nil
}

func (m *mockFeedbackStore) CreateFeedbackTicket(_ context.Context, informadorID string, req models.CreateFeedbackRequest, imatgePath *string, imatges []string) (*models.FeedbackTicket, error) {
	if imatges == nil {
		imatges = []string{}
	}
	t := models.FeedbackTicket{
		ID:           "ticket-new",
		InformadorID: informadorID,
		Tipus:        req.Tipus,
		Resum:        req.Resum,
		Descripcio:   req.Descripcio,
		ImatgePath:   imatgePath,
		Imatges:      imatges,
		Estat:        "pendent",
		CreatedAt:    time.Now(),
	}
	m.tickets = append(m.tickets, t)
	return &t, nil
}

func (m *mockFeedbackStore) GetFeedbackTicketByID(_ context.Context, id string) (*models.FeedbackTicket, error) {
	for i := range m.tickets {
		if m.tickets[i].ID == id {
			return &m.tickets[i], nil
		}
	}
	return &models.FeedbackTicket{
		ID:           id,
		InformadorID: "u-atleta",
		Estat:        "pendent",
	}, nil
}

func (m *mockFeedbackStore) UpdateFeedbackTicket(_ context.Context, _ string, _ string, _ *string, _ []string) error {
	return nil
}

func (m *mockFeedbackStore) GetUsuariByID(_ context.Context, id string) (*models.Usuari, error) {
	if u, ok := m.users[id]; ok {
		return u, nil
	}
	return nil, nil
}

func (m *mockFeedbackStore) ListAllUsuaris(_ context.Context) ([]models.Usuari, error) {
	return []models.Usuari{}, nil
}

func newFeedbackTestRouter(h *Handler, rol, uid string) *gin.Engine {
	r := gin.New()
	api := r.Group("/api")
	authenticated := api.Group("")
	authenticated.Use(func(c *gin.Context) {
		c.Set("rol", rol)
		c.Set("user_id", uid)
		c.Next()
	})
	authenticated.GET("/feedback", h.GetFeedbackTickets)
	authenticated.POST("/feedback", h.CreateFeedbackTicket)

	moderator := authenticated.Group("")
	moderator.Use(middleware.RequireRole("entrenador"))
	moderator.PATCH("/feedback/:id", h.UpdateFeedbackTicket)

	return r
}

func multipartBody(t *testing.T, fields map[string]string) (*bytes.Buffer, string) {
	t.Helper()
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	for k, v := range fields {
		if err := w.WriteField(k, v); err != nil {
			t.Fatalf("write field %s: %v", k, err)
		}
	}
	if err := w.Close(); err != nil {
		t.Fatalf("close multipart writer: %v", err)
	}
	return &buf, w.FormDataContentType()
}

func TestFeedbackPermissionsForAthleteAndModerators(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ms := &mockFeedbackStore{
		tickets: []models.FeedbackTicket{
			{ID: "t-1", InformadorID: "u-atleta", Tipus: "petició", Resum: "Millora", Descripcio: "Detall", Estat: "pendent"},
		},
		users: map[string]*models.Usuari{
			"u-atleta": {ID: "u-atleta", Nom: "Arnau", Rol: "atleta", Actiu: true},
		},
	}
	h := NewHandler(ms, nil, "secret-key", nil, "https://trainee.example.com")

	// Athlete can GET /api/feedback
	t.Run("atleta_can_list_feedback", func(t *testing.T) {
		r := newFeedbackTestRouter(h, "atleta", "u-atleta")
		req := httptest.NewRequest(http.MethodGet, "/api/feedback", nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 for atleta GET /api/feedback, got %d (%s)", w.Code, w.Body.String())
		}
	})

	// Athlete can POST /api/feedback
	t.Run("atleta_can_create_feedback", func(t *testing.T) {
		r := newFeedbackTestRouter(h, "atleta", "u-atleta")
		body, ct := multipartBody(t, map[string]string{
			"tipus":      "petició",
			"resum":      "Afegir resum setmanal",
			"descripcio": "M'agradaria veure el resum de km",
		})
		req := httptest.NewRequest(http.MethodPost, "/api/feedback", body)
		req.Header.Set("Content-Type", ct)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 for atleta POST /api/feedback, got %d (%s)", w.Code, w.Body.String())
		}
	})

	// Athlete cannot PATCH /api/feedback/:id
	t.Run("atleta_cannot_update_feedback", func(t *testing.T) {
		r := newFeedbackTestRouter(h, "atleta", "u-atleta")
		body, ct := multipartBody(t, map[string]string{"estat": "desplegat"})
		req := httptest.NewRequest(http.MethodPatch, "/api/feedback/t-1", body)
		req.Header.Set("Content-Type", ct)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403 for atleta PATCH /api/feedback/:id, got %d (%s)", w.Code, w.Body.String())
		}
	})

	// Entrenador and admin can PATCH /api/feedback/:id
	for _, role := range []string{"entrenador", "admin"} {
		t.Run(role+"_can_update_feedback", func(t *testing.T) {
			r := newFeedbackTestRouter(h, role, "u-"+role)
			body, ct := multipartBody(t, map[string]string{"estat": "en curs"})
			req := httptest.NewRequest(http.MethodPatch, "/api/feedback/t-1", body)
			req.Header.Set("Content-Type", ct)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != http.StatusOK {
				t.Fatalf("expected 200 for %s PATCH /api/feedback/:id, got %d (%s)", role, w.Code, w.Body.String())
			}
		})
	}
}
