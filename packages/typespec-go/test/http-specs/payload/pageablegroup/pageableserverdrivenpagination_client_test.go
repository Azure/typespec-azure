// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package pageablegroup_test

import (
	"context"
	"errors"
	"net/http"
	"pageablegroup"
	"pageablegroup/fake"
	"testing"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	azfake "github.com/Azure/azure-sdk-for-go/sdk/azcore/fake"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

func TestNewLinkPager(t *testing.T) {
	client, err := pageablegroup.NewPageableClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	pager := client.NewPageableServerDrivenPaginationClient().NewLinkPager(nil)
	pageCount := 0
	for pager.More() {
		page, err := pager.NextPage(context.Background())
		require.NoError(t, err)
		require.Len(t, page.Pets, 2)
		pageCount++
		switch pageCount {
		case 1:
			require.Equal(t, []*pageablegroup.Pet{
				{
					ID:   to.Ptr("1"),
					Name: to.Ptr("dog"),
				},
				{
					ID:   to.Ptr("2"),
					Name: to.Ptr("cat"),
				},
			}, page.Pets)
		case 2:
			require.Equal(t, []*pageablegroup.Pet{
				{
					ID:   to.Ptr("3"),
					Name: to.Ptr("bird"),
				},
				{
					ID:   to.Ptr("4"),
					Name: to.Ptr("fish"),
				},
			}, page.Pets)
		}
	}
	require.EqualValues(t, 2, pageCount)
}

func TestNewLinkStringPager(t *testing.T) {
	client, err := pageablegroup.NewPageableClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	pager := client.NewPageableServerDrivenPaginationClient().NewLinkStringPager(nil)
	pageCount := 0
	for pager.More() {
		page, err := pager.NextPage(context.Background())
		require.NoError(t, err)
		require.Len(t, page.Pets, 2)
		pageCount++
		switch pageCount {
		case 1:
			require.Equal(t, []*pageablegroup.Pet{
				{
					ID:   to.Ptr("1"),
					Name: to.Ptr("dog"),
				},
				{
					ID:   to.Ptr("2"),
					Name: to.Ptr("cat"),
				},
			}, page.Pets)
		case 2:
			require.Equal(t, []*pageablegroup.Pet{
				{
					ID:   to.Ptr("3"),
					Name: to.Ptr("bird"),
				},
				{
					ID:   to.Ptr("4"),
					Name: to.Ptr("fish"),
				},
			}, page.Pets)
		}
	}
	require.EqualValues(t, 2, pageCount)
}

func TestNewNestedLinkPager(t *testing.T) {
	client, err := pageablegroup.NewPageableClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	pageCount := 0
	pager := client.NewPageableServerDrivenPaginationClient().NewNestedLinkPager(&pageablegroup.PageableServerDrivenPaginationClientNestedLinkOptions{})
	for pager.More() {
		page, err := pager.NextPage(context.Background())
		require.NoError(t, err)
		require.Len(t, page.NestedItems.Pets, 2)
		pageCount++
		switch pageCount {
		case 1:
			require.Equal(t, []*pageablegroup.Pet{
				{
					ID:   to.Ptr("1"),
					Name: to.Ptr("dog"),
				},
				{
					ID:   to.Ptr("2"),
					Name: to.Ptr("cat"),
				},
			}, page.NestedItems.Pets)
			require.Equal(t, "http://localhost:3000/payload/pageable/server-driven-pagination/nested-link/nextPage", *page.NestedNext.Next)
		case 2:
			require.Equal(t, []*pageablegroup.Pet{
				{
					ID:   to.Ptr("3"),
					Name: to.Ptr("bird"),
				},
				{
					ID:   to.Ptr("4"),
					Name: to.Ptr("fish"),
				},
			}, page.NestedItems.Pets)
			require.Empty(t, page.NestedNext)
		}
	}
	require.EqualValues(t, 2, pageCount)
}

func TestNewLinkPager_FakeErrorCleanup(t *testing.T) {
	t.Run("ResponseErrorOnFinalPage", func(t *testing.T) {
		calls := 0
		srv := fake.PageableServerDrivenPaginationServer{
			NewLinkPager: func(options *pageablegroup.PageableServerDrivenPaginationClientLinkOptions) (resp azfake.PagerResponder[pageablegroup.PageableServerDrivenPaginationClientLinkResponse]) {
				calls++
				if calls == 1 {
					resp.AddPage(http.StatusOK, pageablegroup.PageableServerDrivenPaginationClientLinkResponse{
						LinkResponse: pageablegroup.LinkResponse{
							Pets: []*pageablegroup.Pet{{ID: to.Ptr("1"), Name: to.Ptr("dog")}},
						},
					}, nil)
					resp.AddResponseError(http.StatusInternalServerError, "PagerFailed")
					return
				}
				resp.AddPage(http.StatusOK, pageablegroup.PageableServerDrivenPaginationClientLinkResponse{
					LinkResponse: pageablegroup.LinkResponse{
						Pets: []*pageablegroup.Pet{{ID: to.Ptr("2"), Name: to.Ptr("cat")}},
					},
				}, nil)
				return
			},
		}

		client, err := pageablegroup.NewPageableClientWithNoCredential("https://fake.endpoint", &pageablegroup.PageableClientOptions{
			ClientOptions: azcore.ClientOptions{
				Transport: fake.NewPageableServerDrivenPaginationServerTransport(&srv),
			},
		})
		require.NoError(t, err)

		pager := client.NewPageableServerDrivenPaginationClient().NewLinkPager(nil)
		page, err := pager.NextPage(context.Background())
		require.NoError(t, err)
		require.Equal(t, []*pageablegroup.Pet{{ID: to.Ptr("1"), Name: to.Ptr("dog")}}, page.Pets)

		_, err = pager.NextPage(context.Background())
		var respErr *azcore.ResponseError
		require.ErrorAs(t, err, &respErr)
		require.Equal(t, "PagerFailed", respErr.ErrorCode)
		require.False(t, pager.More())

		// A fresh pager on the same path must invoke the fake handler again.
		freshPager := client.NewPageableServerDrivenPaginationClient().NewLinkPager(nil)
		page, err = freshPager.NextPage(context.Background())
		require.NoError(t, err)
		require.Equal(t, []*pageablegroup.Pet{{ID: to.Ptr("2"), Name: to.Ptr("cat")}}, page.Pets)
		require.False(t, freshPager.More())
		require.Equal(t, 2, calls)
	})

	t.Run("MidSequenceErrorDiscardsRemainingPages", func(t *testing.T) {
		calls := 0
		pageErr := errors.New("transient page failure")
		srv := fake.PageableServerDrivenPaginationServer{
			NewLinkPager: func(options *pageablegroup.PageableServerDrivenPaginationClientLinkOptions) (resp azfake.PagerResponder[pageablegroup.PageableServerDrivenPaginationClientLinkResponse]) {
				calls++
				if calls == 1 {
					resp.AddPage(http.StatusOK, pageablegroup.PageableServerDrivenPaginationClientLinkResponse{
						LinkResponse: pageablegroup.LinkResponse{
							Pets: []*pageablegroup.Pet{{ID: to.Ptr("1"), Name: to.Ptr("dog")}},
						},
					}, nil)
					resp.AddError(pageErr)
					resp.AddPage(http.StatusOK, pageablegroup.PageableServerDrivenPaginationClientLinkResponse{
						LinkResponse: pageablegroup.LinkResponse{
							Pets: []*pageablegroup.Pet{{ID: to.Ptr("stale"), Name: to.Ptr("stale")}},
						},
					}, nil)
					return
				}
				resp.AddPage(http.StatusOK, pageablegroup.PageableServerDrivenPaginationClientLinkResponse{
					LinkResponse: pageablegroup.LinkResponse{
						Pets: []*pageablegroup.Pet{{ID: to.Ptr("fresh"), Name: to.Ptr("cat")}},
					},
				}, nil)
				return
			},
		}

		client, err := pageablegroup.NewPageableClientWithNoCredential("https://fake.endpoint", &pageablegroup.PageableClientOptions{
			ClientOptions: azcore.ClientOptions{
				Transport: fake.NewPageableServerDrivenPaginationServerTransport(&srv),
			},
		})
		require.NoError(t, err)

		pager := client.NewPageableServerDrivenPaginationClient().NewLinkPager(nil)
		_, err = pager.NextPage(context.Background())
		require.NoError(t, err)

		_, err = pager.NextPage(context.Background())
		require.ErrorIs(t, err, pageErr)
		require.False(t, pager.More())

		// A fresh pager must invoke the fake handler instead of receiving the abandoned page.
		freshPager := client.NewPageableServerDrivenPaginationClient().NewLinkPager(nil)
		page, err := freshPager.NextPage(context.Background())
		require.NoError(t, err)
		require.Equal(t, []*pageablegroup.Pet{{ID: to.Ptr("fresh"), Name: to.Ptr("cat")}}, page.Pets)
		require.Equal(t, 2, calls)
	})
}
