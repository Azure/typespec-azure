import { ClientOptions } from '@azure-rest/core-client';
import { isRestError } from '@azure/core-rest-pipeline';
import { OperationOptions } from '@azure-rest/core-client';
import { Pipeline } from '@azure/core-rest-pipeline';
import { RestError } from '@azure/core-rest-pipeline';

export declare class AccessClient {
    private _client;
    readonly pipeline: Pipeline;
    constructor(options?: AccessClientOptionalParams);
    public(name: string, options?: PublicOptionalParams): Promise<SharedModel>;
    publicDecoratorInPublic(name: string, options?: PublicDecoratorInPublicOptionalParams): Promise<PublicDecoratorModelInPublic>;
    noDecoratorInPublic(name: string, options?: NoDecoratorInPublicOptionalParams): Promise<NoDecoratorModelInPublic>;
}

export declare interface AccessClientOptionalParams extends ClientOptions {
}

export { isRestError }

export declare interface NoDecoratorInPublicOptionalParams extends OperationOptions {
}

export declare interface NoDecoratorModelInPublic {
    name: string;
}

export declare interface PublicDecoratorInPublicOptionalParams extends OperationOptions {
}

export declare interface PublicDecoratorModelInInternal {
    name: string;
}

export declare interface PublicDecoratorModelInPublic {
    name: string;
}

export declare interface PublicOptionalParams extends OperationOptions {
}

export { RestError }

export declare interface SharedModel {
    name: string;
}

export { }
