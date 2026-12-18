// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

package alternatetypegroup_test

import (
	"alternatetypegroup"
	"context"
	"testing"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	geojson "github.com/paulmach/go.geojson"
	"github.com/stretchr/testify/require"
)

func newExternalTypeClient(t *testing.T) *alternatetypegroup.AlternateTypeExternalTypeClient {
	client, err := alternatetypegroup.NewAlternateTypeClientWithNoCredential("http://localhost:3000", nil)
	require.NoError(t, err)
	return client.NewAlternateTypeExternalTypeClient()
}

func newFeature() *geojson.Feature {
	feature := geojson.NewPointFeature([]float64{-122.25, 37.87})
	feature.ID = "feature-1"
	feature.Properties = map[string]any{
		"name":      "A single point of interest",
		"category":  "landmark",
		"elevation": 100,
	}
	return feature
}

func requireFeature(t *testing.T, feature *geojson.Feature) {
	require.NotNil(t, feature)
	require.Equal(t, "Feature", feature.Type)
	require.Equal(t, "feature-1", feature.ID)
	require.NotNil(t, feature.Geometry)
	require.Equal(t, geojson.GeometryPoint, feature.Geometry.Type)
	require.Equal(t, []float64{-122.25, 37.87}, feature.Geometry.Point)
	require.Equal(t, map[string]any{
		"name":      "A single point of interest",
		"category":  "landmark",
		"elevation": float64(100),
	}, feature.Properties)
}

func TestAlternateTypeExternalTypeClientGetModel(t *testing.T) {
	resp, err := newExternalTypeClient(t).GetModel(context.Background(), nil)
	require.NoError(t, err)
	requireFeature(t, resp.Feature)
}

func TestAlternateTypeExternalTypeClientPutModel(t *testing.T) {
	resp, err := newExternalTypeClient(t).PutModel(context.Background(), *newFeature(), nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}

func TestAlternateTypeExternalTypeClientGetProperty(t *testing.T) {
	resp, err := newExternalTypeClient(t).GetProperty(context.Background(), nil)
	require.NoError(t, err)
	require.Equal(t, to.Ptr("extra"), resp.AdditionalProperty)
	requireFeature(t, resp.Feature)
}

func TestAlternateTypeExternalTypeClientPutProperty(t *testing.T) {
	resp, err := newExternalTypeClient(t).PutProperty(context.Background(), alternatetypegroup.ModelWithFeatureProperty{
		AdditionalProperty: to.Ptr("extra"),
		Feature:            newFeature(),
	}, nil)
	require.NoError(t, err)
	require.Zero(t, resp)
}
