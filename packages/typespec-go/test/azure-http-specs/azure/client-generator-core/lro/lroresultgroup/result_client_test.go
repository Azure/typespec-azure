// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package lroresultgroup_test

import (
	"context"
	"errors"
	"lroresultgroup"
	"lroresultgroup/fake"
	"net/http"
	"testing"
	"time"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	azfake "github.com/Azure/azure-sdk-for-go/sdk/azcore/fake"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

func TestResultClient_BeginCreateDefault(t *testing.T) {
	client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)

	poller, err := client.BeginCreateDefault(context.Background(), "default", lroresultgroup.Job{
		Status: to.Ptr(lroresultgroup.JobStatusRunning),
	}, nil)
	require.NoError(t, err)

	resp, err := poller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
		Frequency: time.Second,
	})
	require.NoError(t, err)
	require.Equal(t, "default", *resp.ID)
	require.Equal(t, lroresultgroup.JobStatusSucceeded, *resp.Status)
	require.Equal(t, "completed", *resp.Result.Value)
}

func TestResultClient_BeginCreateWithClientLroResult(t *testing.T) {
	client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)

	poller, err := client.BeginCreateWithClientLroResult(context.Background(), "client-result", lroresultgroup.Job{
		Status: to.Ptr(lroresultgroup.JobStatusRunning),
	}, nil)
	require.NoError(t, err)

	resp, err := poller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
		Frequency: time.Second,
	})
	require.NoError(t, err)
	require.Equal(t, "completed", *resp.Value)
}

func TestResultClient_BeginCreateWithClientLroResultFake(t *testing.T) {
	srv := fake.ResultServer{
		BeginCreateWithClientLroResult: func(ctx context.Context, id string, resource lroresultgroup.Job, options *lroresultgroup.ResultClientBeginCreateWithClientLroResultOptions) (resp azfake.PollerResponder[lroresultgroup.ResultClientCreateWithClientLroResultResponse], errResp azfake.ErrorResponder) {
			resp.SetTerminalResponse(http.StatusOK, lroresultgroup.ResultClientCreateWithClientLroResultResponse{
				JobResult: lroresultgroup.JobResult{
					Value: to.Ptr("completed"),
				},
			}, nil)
			return
		},
	}
	client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", &lroresultgroup.ResultClientOptions{
		ClientOptions: azcore.ClientOptions{
			Transport: fake.NewResultServerTransport(&srv),
		},
	})
	require.NoError(t, err)

	poller, err := client.BeginCreateWithClientLroResult(context.Background(), "client-result", lroresultgroup.Job{
		Status: to.Ptr(lroresultgroup.JobStatusRunning),
	}, nil)
	require.NoError(t, err)

	resp, err := poller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
		Frequency: time.Second,
	})
	require.NoError(t, err)
	require.Equal(t, "completed", *resp.Value)
}

func TestResultClient_BeginCreateWithClientLroResultFakeErrorCleanup(t *testing.T) {
	t.Run("TerminalErrorRemovesExhaustedResponder", func(t *testing.T) {
		calls := 0
		srv := fake.ResultServer{
			BeginCreateWithClientLroResult: func(ctx context.Context, id string, resource lroresultgroup.Job, options *lroresultgroup.ResultClientBeginCreateWithClientLroResultOptions) (resp azfake.PollerResponder[lroresultgroup.ResultClientCreateWithClientLroResultResponse], errResp azfake.ErrorResponder) {
				calls++
				if calls == 1 {
					resp.AddNonTerminalResponse(http.StatusCreated, nil)
					resp.SetTerminalError(http.StatusConflict, "OperationFailed")
					return
				}
				resp.SetTerminalResponse(http.StatusOK, lroresultgroup.ResultClientCreateWithClientLroResultResponse{
					JobResult: lroresultgroup.JobResult{
						Value: to.Ptr("recovered"),
					},
				}, nil)
				return
			},
		}
		client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", &lroresultgroup.ResultClientOptions{
			ClientOptions: azcore.ClientOptions{
				Transport: fake.NewResultServerTransport(&srv),
			},
		})
		require.NoError(t, err)

		poller, err := client.BeginCreateWithClientLroResult(context.Background(), "client-result", lroresultgroup.Job{
			Status: to.Ptr(lroresultgroup.JobStatusRunning),
		}, nil)
		require.NoError(t, err)

		_, err = poller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
			Frequency: time.Millisecond,
		})
		var respErr *azcore.ResponseError
		require.ErrorAs(t, err, &respErr)
		require.Equal(t, "OperationFailed", respErr.ErrorCode)

		// A fresh Begin call for the same resource must invoke the fake handler again.
		freshPoller, err := client.BeginCreateWithClientLroResult(context.Background(), "client-result", lroresultgroup.Job{
			Status: to.Ptr(lroresultgroup.JobStatusRunning),
		}, nil)
		require.NoError(t, err)

		resp, err := freshPoller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
			Frequency: time.Millisecond,
		})
		require.NoError(t, err)
		require.Equal(t, "recovered", *resp.Value)
		require.Equal(t, 2, calls)
	})

	t.Run("NonTerminalPollingErrorKeepsQueuedResponses", func(t *testing.T) {
		calls := 0
		pollErr := errors.New("flaky network")
		srv := fake.ResultServer{
			BeginCreateWithClientLroResult: func(ctx context.Context, id string, resource lroresultgroup.Job, options *lroresultgroup.ResultClientBeginCreateWithClientLroResultOptions) (resp azfake.PollerResponder[lroresultgroup.ResultClientCreateWithClientLroResultResponse], errResp azfake.ErrorResponder) {
				calls++
				resp.AddNonTerminalResponse(http.StatusCreated, nil)
				resp.AddPollingError(pollErr)
				resp.SetTerminalResponse(http.StatusOK, lroresultgroup.ResultClientCreateWithClientLroResultResponse{
					JobResult: lroresultgroup.JobResult{
						Value: to.Ptr("completed"),
					},
				}, nil)
				return
			},
		}
		client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", &lroresultgroup.ResultClientOptions{
			ClientOptions: azcore.ClientOptions{
				Transport: fake.NewResultServerTransport(&srv),
			},
		})
		require.NoError(t, err)

		poller, err := client.BeginCreateWithClientLroResult(context.Background(), "client-result", lroresultgroup.Job{
			Status: to.Ptr(lroresultgroup.JobStatusRunning),
		}, nil)
		require.NoError(t, err)

		_, err = poller.Poll(context.Background())
		require.ErrorIs(t, err, pollErr)
		require.False(t, poller.Done())

		_, err = poller.Poll(context.Background())
		require.NoError(t, err)
		require.True(t, poller.Done())

		resp, err := poller.Result(context.Background())
		require.NoError(t, err)
		require.Equal(t, "completed", *resp.Value)
		require.Equal(t, 1, calls)
	})
}

func TestResultClient_BeginCreateDefaultFailure(t *testing.T) {
	client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)

	poller, err := client.BeginCreateDefaultFailure(context.Background(), "default-failure", lroresultgroup.Job{
		Status: to.Ptr(lroresultgroup.JobStatusRunning),
	}, nil)
	require.NoError(t, err)

	resp, err := poller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
		Frequency: time.Second,
	})
	var respErr *azcore.ResponseError
	require.ErrorAs(t, err, &respErr)
	require.Zero(t, resp)
}

func TestResultClient_BeginCreateClientResultFailure(t *testing.T) {
	client, err := lroresultgroup.NewResultClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)

	poller, err := client.BeginCreateClientResultFailure(context.Background(), "client-result-failure", lroresultgroup.Job{
		Status: to.Ptr(lroresultgroup.JobStatusRunning),
	}, nil)
	require.NoError(t, err)

	resp, err := poller.PollUntilDone(context.Background(), &runtime.PollUntilDoneOptions{
		Frequency: time.Second,
	})
	var respErr *azcore.ResponseError
	require.ErrorAs(t, err, &respErr)
	require.Zero(t, resp)
}
