package handler

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"onlinejudge/backend/internal/service"
)

func (s *Server) handleAdminContests(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	switch r.Method {
	case http.MethodGet:
		contests, err := s.contests.ListAdminContests(r.Context())
		if err != nil {
			writeAdminContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"contests": contests})
	case http.MethodPost:
		var body struct {
			service.AdminContestInput
			Problems []service.AdminContestProblemInput `json:"problems"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "入力の形式を確認してください。")
			return
		}
		contest, err := s.contests.CreateAdminContest(r.Context(), body.AdminContestInput, body.Problems)
		if err != nil {
			writeAdminContestError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, contest)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (s *Server) handleAdminContestDetail(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	parts, ok := pathParts(r.URL.Path, "/api/admin/contests/")
	if !ok {
		writeError(w, http.StatusNotFound, "contest not found")
		return
	}
	contestID, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || contestID <= 0 {
		writeError(w, http.StatusNotFound, "contest not found")
		return
	}

	switch {
	case len(parts) == 1:
		s.handleAdminContestSettings(w, r, contestID)
	case len(parts) == 2 && parts[1] == "problems":
		s.handleAdminContestProblems(w, r, contestID)
	case len(parts) == 3 && parts[1] == "problems" && parts[2] == "reorder":
		s.handleAdminContestProblemReorder(w, r, contestID)
	case len(parts) == 3 && parts[1] == "problems":
		s.handleAdminContestProblemDelete(w, r, contestID, parts[2])
	default:
		writeError(w, http.StatusNotFound, "contest route not found")
	}
}

func (s *Server) handleAdminContestSettings(w http.ResponseWriter, r *http.Request, contestID int64) {
	switch r.Method {
	case http.MethodGet:
		contest, err := s.contests.GetAdminContest(r.Context(), contestID)
		if err != nil {
			writeAdminContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, contest)
	case http.MethodPatch:
		var body service.AdminContestInput
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "入力の形式を確認してください。")
			return
		}
		contest, err := s.contests.UpdateAdminContest(r.Context(), contestID, body)
		if err != nil {
			writeAdminContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, contest)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (s *Server) handleAdminContestProblems(w http.ResponseWriter, r *http.Request, contestID int64) {
	switch r.Method {
	case http.MethodGet:
		problems, err := s.contests.ListAdminContestProblems(r.Context(), contestID)
		if err != nil {
			writeAdminContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"problems": problems})
	case http.MethodPost:
		var body service.AdminContestProblemInput
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "入力の形式を確認してください。")
			return
		}
		problem, err := s.contests.AddAdminContestProblem(r.Context(), contestID, body)
		if err != nil {
			writeAdminContestError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, problem)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (s *Server) handleAdminContestProblemReorder(w http.ResponseWriter, r *http.Request, contestID int64) {
	if r.Method != http.MethodPatch {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	var body struct {
		Problems []service.AdminContestProblemOrder `json:"problems"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Problems == nil {
		writeError(w, http.StatusBadRequest, "並べ替える問題の一覧を指定してください。")
		return
	}
	problems, err := s.contests.ReorderAdminContestProblems(r.Context(), contestID, body.Problems)
	if err != nil {
		writeAdminContestError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"problems": problems})
}

func (s *Server) handleAdminContestProblemDelete(w http.ResponseWriter, r *http.Request, contestID int64, value string) {
	if r.Method != http.MethodDelete {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	id, err := strconv.ParseInt(value, 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusNotFound, "contest problem not found")
		return
	}
	if err := s.contests.DeleteAdminContestProblem(r.Context(), contestID, id); err != nil {
		writeAdminContestError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writeAdminContestError(w http.ResponseWriter, err error) {
	var dbError *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		writeError(w, http.StatusNotFound, "コンテストまたは問題が見つかりません。")
	case errors.Is(err, service.ErrContestProblemsChanged):
		writeError(w, http.StatusConflict, err.Error())
	case errors.Is(err, service.ErrInvalidInput):
		writeError(w, http.StatusBadRequest, strings.TrimPrefix(err.Error(), service.ErrInvalidInput.Error()+": "))
	case errors.As(err, &dbError) && dbError.Code == "23505":
		message := "問題、ラベル、または表示順が重複しています。"
		if dbError.ConstraintName == "contests_slug_key" {
			message = "このslugはすでに使用されています。"
		}
		writeError(w, http.StatusConflict, message)
	case dbError != nil && dbError.ConstraintName == "submissions_contest_problem_fk" &&
		(dbError.Code == "23503" || dbError.Code == "23001"):
		writeError(w, http.StatusConflict, "提出済みのコンテスト問題は削除できません。")
	default:
		log.Printf("admin contest request: %v", err)
		writeError(w, http.StatusInternalServerError, "コンテストの処理に失敗しました。")
	}
}
