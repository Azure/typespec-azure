---
title: 5. Defining Custom Actions
description: Defining custom actions on ARM resources
llmstxt: true
---

Some resources will provide more than the standard CRUD operations and will need to define a custom action endpoint. Additional resource operations can be added to the `interface` where you defined standard resource operations, using the `ArmResourceAction` templates.

For example, to add an additional `POST` action called `/notify` to the standard operations of `User`:

```typespec
/** The details of a user notification */
model NotificationDetails {
  /** The notification message */
  message: string;

  /** If true, the notification is urgent */
  urgent: boolean;
}

/** The result of sending a notification */
model NotificationResult {
  /** The identifier for the sent notification */
  notificationId: string;
}

@armResourceOperations
interface Users {
  get is ArmResourceRead<User>;
  create is ArmResourceCreateOrReplaceAsync<User>;
  update is ArmCustomPatchSync<
    User,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<User, UserProperties>
  >;
  delete is ArmResourceDeleteSync<User>;
  listByResourceGroup is ArmResourceListByParent<User>;
  listBySubscription is ArmListBySubscription<User>;
  /** Send a notification to the user */
  @action("notify")
  notifyUser is ArmResourceActionNoContentSync<User, NotificationDetails>;
}
```

The following operation templates for different kinds of actions are provided in the `Azure.ResourceManager` namespace:

| Template                                                       | Description                                                                                        |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `ArmResourceActionNoContentSync<TResource, TRequest>`          | Synchronous action with no data in the response, providing the resource type and request payload.  |
| `ArmResourceActionNoResponseContentAsync<TResource, TRequest>` | Asynchronous action with no data in the response, providing the resource type and request payload. |
| `ArmResourceActionSync<TResource, TRequest, TResponse>`        | Synchronous action, providing the resource type and request and response payload.                  |
| `ArmResourceActionAsync<TResource, TRequest, TResponse>`       | Asynchronous action, providing the resource type and request and response payload.                 |

## Custom Operations

Alternately, you may define custom operations for extraordinary scenarios. Be sure to have a discussion with the ARM team before defining a custom operation.
There are strict guidelines around ARM operations, and you may need to get special signoff for operation that are not expressible using the templates.

In a custom operation, you define the operation parameters, responses, http verb, and so on. For example, here is an operation defining a simple custom action.

```typespec
@armResourceOperations
interface Users {
  /** Send a notification to the user */
  @armResourceAction(User)
  @post
  @action("notify")
  notifyUser(...ResourceInstanceParameters<User>, @body notification: NotificationDetails):
    | ArmResponse<NotificationResult>
    | ErrorResponse;
}
```

Use this declaration instead of the earlier `notifyUser` operation when the action returns a `NotificationResult` body.

### ARM Response Types

Custom operations in ARM still need to respect the correct response schema. This library provides standard ARM response types to help with reusability and compliance.

| Model                               | Code | Description                                                                                                                 |
| ----------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------- |
| `ArmResponse<T>`                    | 200  | Base Arm 200 response.                                                                                                      |
| `ArmCreatedResponse<T>`             | 201  | Resource created response.                                                                                                  |
| `ArmNoContentResponse<TMessage>`    | 204  | No Content (success). The parameter is the documentation for the response (by default, `Operation completed successfully`). |
| `ArmDeletedResponse`                | 200  | Resource deleted response.                                                                                                  |
| `ArmDeleteAcceptedResponse`         | 202  | Resource deletion in progress response.                                                                                     |
| `ArmDeletedNoContentResponse`       | 204  | Resource deleted response.                                                                                                  |
| `ResourceListResult<TResource>`     | 200  | A resource page body; use `ArmResponse<ResourceListResult<TResource>>` for an explicit response.                            |
| `ResourceListCustomResult<TResult>` | 200  | A page body for custom result types.                                                                                        |
| `ErrorResponse`                     | x    | Error response.                                                                                                             |

### Common Operation Parameters

There are a number of model types which specify common parameters which are used in resource type operations:

| Model                                    | In           | Description                                               |
| ---------------------------------------- | ------------ | --------------------------------------------------------- |
| `ApiVersionParameter`                    | query        | `api-version` parameter                                   |
| `SubscriptionIdParameter`                | path         | Subscription ID path parameter                            |
| `CommonTypes.ResourceGroupNameParameter` | path         | Resource Group Name path parameter                        |
| `ResourceInstanceParameters<TResource>`  | path & query | Identity parameters for a resource, including api-version |
| `ResourceUriParameter`                   | path         | Resource uri path parameter                               |
| `CommonTypes.OperationIdParameter`       | path         | Operation Id path parameter                               |

## Name Availability Operations

Sometimes, resource names must be globally unique or unique within a specified location. The following operation templates are provided in the `Azure.ResourceManager` namespace for checking name availability:

| Template                                                              | Description                                          |
| --------------------------------------------------------------------- | ---------------------------------------------------- |
| `checkLocalNameAvailability<TRequest, TResponse, TAdditionalParams>`  | Checks name availability based on an Azure location. |
| `checkGlobalNameAvailability<TRequest, TResponse, TAdditionalParams>` | Checks name availability globally.                   |

These templates have default values so that they are normally used without specifying any template parameters.

### Custom Name Check Operation

The above templates are specializations of the following template in the `Azure.ResourceManager.Foundations` namespace:

| Template                                                                          | Description                                                      |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `checkNameAvailability<TScopeParameters, TRequest, TResponse, TAdditionalParams>` | Checks name availability based on the provided scope parameters. |

For reference, the standard templates use the following `TScopeParameters`:

| Operation                      | Scope Parameters                                                               |
| ------------------------------ | ------------------------------------------------------------------------------ |
| Global Name Availability Check | `SubscriptionIdParameter, DefaultProviderNamespace`                            |
| Local Name Availability Check  | `SubscriptionIdParameter, DefaultProviderNamespace, LocationResourceParameter` |
