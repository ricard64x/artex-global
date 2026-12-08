package agent

import (
	"testing"

	actool "github.com/Autumn-27/norma/tool"
)

func TestLocalWorkspaceFailureIsInconclusive(t *testing.T) {
	msg := "cp: cannot create regular file '/app/data/tasks/41/i205/harvest_static.py': Permission denied"
	result := ExplainToolRuntimeFailure(actool.Text(msg), "")
	if !result.IsError {
		t.Fatal("local copy failure must be an error")
	}
	if IsLocalWorkspaceError("HTTP 403: Permission denied") {
		t.Fatal("remote rejection is not a local permission failure")
	}
}
