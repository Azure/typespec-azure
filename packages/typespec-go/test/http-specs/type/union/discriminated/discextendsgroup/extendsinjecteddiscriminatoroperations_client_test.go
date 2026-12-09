// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package discextendsgroup_test

import (
	"context"
	"discextendsgroup"
	"testing"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/stretchr/testify/require"
)

func TestExtendsInjectedDiscriminatorOperationsClientGetCat(t *testing.T) {
	client := newClient(t).NewExtendsInjectedDiscriminatorClient().NewExtendsInjectedDiscriminatorOperationsClient()
	resp, err := client.GetCat(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.InjectedCat{
		Kind: to.Ptr("cat"),
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, resp.InjectedPetBaseClassification)
}

func TestExtendsInjectedDiscriminatorOperationsClientPutCat(t *testing.T) {
	client := newClient(t).NewExtendsInjectedDiscriminatorClient().NewExtendsInjectedDiscriminatorOperationsClient()
	resp, err := client.PutCat(context.Background(), &discextendsgroup.InjectedCat{
		Name: to.Ptr("Whiskers"),
		Meow: to.Ptr(true),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}

func TestExtendsInjectedDiscriminatorOperationsClientGetDog(t *testing.T) {
	client := newClient(t).NewExtendsInjectedDiscriminatorClient().NewExtendsInjectedDiscriminatorOperationsClient()
	resp, err := client.GetDog(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, &discextendsgroup.InjectedDog{
		Kind: to.Ptr("dog"),
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, resp.InjectedPetBaseClassification)
}

func TestExtendsInjectedDiscriminatorOperationsClientPutDog(t *testing.T) {
	client := newClient(t).NewExtendsInjectedDiscriminatorClient().NewExtendsInjectedDiscriminatorOperationsClient()
	resp, err := client.PutDog(context.Background(), &discextendsgroup.InjectedDog{
		Name: to.Ptr("Rex"),
		Bark: to.Ptr(false),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}
