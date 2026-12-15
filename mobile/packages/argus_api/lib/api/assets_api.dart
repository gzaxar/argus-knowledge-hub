//
// AUTO-GENERATED FILE, DO NOT MODIFY!
//
// @dart=2.18

// ignore_for_file: unused_element, unused_import
// ignore_for_file: always_put_required_named_parameters_first
// ignore_for_file: constant_identifier_names
// ignore_for_file: lines_longer_than_80_chars

part of openapi.api;


class AssetsApi {
  AssetsApi([ApiClient? apiClient]) : apiClient = apiClient ?? defaultApiClient;

  final ApiClient apiClient;

  /// Asset Type Counts
  ///
  /// How many visible records in use (not deleted, retired or merged) each type has (its own, not its subtypes'): what a type tree shows beside each type.
  ///
  /// Note: This method returns the HTTP [Response].
  ///
  /// Parameters:
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<Response> assetTypeCountsWithHttpInfo({ String? authorization, String? xWorkspaceId, }) async {
    // ignore: prefer_const_declarations
    final path = r'/v1/assets/type-counts';

    // ignore: prefer_final_locals
    Object? postBody;

    final queryParams = <QueryParam>[];
    final headerParams = <String, String>{};
    final formParams = <String, String>{};

    if (authorization != null) {
      headerParams[r'authorization'] = parameterToString(authorization);
    }
    if (xWorkspaceId != null) {
      headerParams[r'X-Workspace-Id'] = parameterToString(xWorkspaceId);
    }

    const contentTypes = <String>[];


    return apiClient.invokeAPI(
      path,
      'GET',
      queryParams,
      postBody,
      headerParams,
      formParams,
      contentTypes.isEmpty ? null : contentTypes.first,
    );
  }

  /// Asset Type Counts
  ///
  /// How many visible records in use (not deleted, retired or merged) each type has (its own, not its subtypes'): what a type tree shows beside each type.
  ///
  /// Parameters:
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<Map<String, int>?> assetTypeCounts({ String? authorization, String? xWorkspaceId, }) async {
    final response = await assetTypeCountsWithHttpInfo( authorization: authorization, xWorkspaceId: xWorkspaceId, );
    if (response.statusCode >= HttpStatus.badRequest) {
      throw ApiException(response.statusCode, await _decodeBodyBytes(response));
    }
    // When a remote server returns no body with a status of 204, we shall not decode it.
    // At the time of writing this, `dart:convert` will throw an "Unexpected end of input"
    // FormatException when trying to decode an empty string.
    if (response.body.isNotEmpty && response.statusCode != HttpStatus.noContent) {
      return Map<String, int>.from(await apiClient.deserializeAsync(await _decodeBodyBytes(response), 'Map<String, int>'),);

    }
    return null;
  }

  /// Create Asset
  ///
  /// Note: This method returns the HTTP [Response].
  ///
  /// Parameters:
  ///
  /// * [AssetCreate] assetCreate (required):
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<Response> createAssetWithHttpInfo(AssetCreate assetCreate, { String? authorization, String? xWorkspaceId, }) async {
    // ignore: prefer_const_declarations
    final path = r'/v1/assets';

    // ignore: prefer_final_locals
    Object? postBody = assetCreate;

    final queryParams = <QueryParam>[];
    final headerParams = <String, String>{};
    final formParams = <String, String>{};

    if (authorization != null) {
      headerParams[r'authorization'] = parameterToString(authorization);
    }
    if (xWorkspaceId != null) {
      headerParams[r'X-Workspace-Id'] = parameterToString(xWorkspaceId);
    }

    const contentTypes = <String>['application/json'];


    return apiClient.invokeAPI(
      path,
      'POST',
      queryParams,
      postBody,
      headerParams,
      formParams,
      contentTypes.isEmpty ? null : contentTypes.first,
    );
  }

  /// Create Asset
  ///
  /// Parameters:
  ///
  /// * [AssetCreate] assetCreate (required):
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<AssetOut?> createAsset(AssetCreate assetCreate, { String? authorization, String? xWorkspaceId, }) async {
    final response = await createAssetWithHttpInfo(assetCreate,  authorization: authorization, xWorkspaceId: xWorkspaceId, );
    if (response.statusCode >= HttpStatus.badRequest) {
      throw ApiException(response.statusCode, await _decodeBodyBytes(response));
    }
    // When a remote server returns no body with a status of 204, we shall not decode it.
    // At the time of writing this, `dart:convert` will throw an "Unexpected end of input"
    // FormatException when trying to decode an empty string.
    if (response.body.isNotEmpty && response.statusCode != HttpStatus.noContent) {
      return await apiClient.deserializeAsync(await _decodeBodyBytes(response), 'AssetOut',) as AssetOut;
    
    }
    return null;
  }

  /// Get Asset
  ///
  /// Note: This method returns the HTTP [Response].
  ///
  /// Parameters:
  ///
  /// * [String] uid (required):
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<Response> getAssetWithHttpInfo(String uid, { String? authorization, String? xWorkspaceId, }) async {
    // ignore: prefer_const_declarations
    final path = r'/v1/assets/{uid}'
      .replaceAll('{uid}', uid);

    // ignore: prefer_final_locals
    Object? postBody;

    final queryParams = <QueryParam>[];
    final headerParams = <String, String>{};
    final formParams = <String, String>{};

    if (authorization != null) {
      headerParams[r'authorization'] = parameterToString(authorization);
    }
    if (xWorkspaceId != null) {
      headerParams[r'X-Workspace-Id'] = parameterToString(xWorkspaceId);
    }

    const contentTypes = <String>[];


    return apiClient.invokeAPI(
      path,
      'GET',
      queryParams,
      postBody,
      headerParams,
      formParams,
      contentTypes.isEmpty ? null : contentTypes.first,
    );
  }

  /// Get Asset
  ///
  /// Parameters:
  ///
  /// * [String] uid (required):
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<AssetOut?> getAsset(String uid, { String? authorization, String? xWorkspaceId, }) async {
    final response = await getAssetWithHttpInfo(uid,  authorization: authorization, xWorkspaceId: xWorkspaceId, );
    if (response.statusCode >= HttpStatus.badRequest) {
      throw ApiException(response.statusCode, await _decodeBodyBytes(response));
    }
    // When a remote server returns no body with a status of 204, we shall not decode it.
    // At the time of writing this, `dart:convert` will throw an "Unexpected end of input"
    // FormatException when trying to decode an empty string.
    if (response.body.isNotEmpty && response.statusCode != HttpStatus.noContent) {
      return await apiClient.deserializeAsync(await _decodeBodyBytes(response), 'AssetOut',) as AssetOut;
    
    }
    return null;
  }

  /// List Assets
  ///
  /// Note: This method returns the HTTP [Response].
  ///
  /// Parameters:
  ///
  /// * [String] schemaUid:
  ///
  /// * [bool] includeSubtypes:
  ///   With schema_uid: also the records of every type below it.
  ///
  /// * [String] q:
  ///   Only records whose key, name, a label (a QR code, a barcode, a former key, an alias), serial, inventory number or MAC contains this, ignoring case.
  ///
  /// * [String] sort:
  ///
  /// * [String] order:
  ///
  /// * [int] limit:
  ///   A page of at most this many, with the total in X-Total-Count. Without it, every record (deleted and retired ones are not left out).
  ///
  /// * [int] offset:
  ///
  /// * [bool] includeRetired:
  ///   A page also holds retired and merged records.
  ///
  /// * [bool] places:
  ///   Only places: Location and every type below it (a building, a room, an area, a rack) — to choose where something is.
  ///
  /// * [String] inside:
  ///   Only records placed inside this place, however deep (in its rooms, their racks…).
  ///
  /// * [bool] own:
  ///   Only this workspace's own records: not those other workspaces share (a shared catalogue's vendors and product models).
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<Response> listAssetsWithHttpInfo({ String? schemaUid, bool? includeSubtypes, String? q, String? sort, String? order, int? limit, int? offset, bool? includeRetired, bool? places, String? inside, bool? own, String? authorization, String? xWorkspaceId, }) async {
    // ignore: prefer_const_declarations
    final path = r'/v1/assets';

    // ignore: prefer_final_locals
    Object? postBody;

    final queryParams = <QueryParam>[];
    final headerParams = <String, String>{};
    final formParams = <String, String>{};

    if (schemaUid != null) {
      queryParams.addAll(_queryParams('', 'schema_uid', schemaUid));
    }
    if (includeSubtypes != null) {
      queryParams.addAll(_queryParams('', 'include_subtypes', includeSubtypes));
    }
    if (q != null) {
      queryParams.addAll(_queryParams('', 'q', q));
    }
    if (sort != null) {
      queryParams.addAll(_queryParams('', 'sort', sort));
    }
    if (order != null) {
      queryParams.addAll(_queryParams('', 'order', order));
    }
    if (limit != null) {
      queryParams.addAll(_queryParams('', 'limit', limit));
    }
    if (offset != null) {
      queryParams.addAll(_queryParams('', 'offset', offset));
    }
    if (includeRetired != null) {
      queryParams.addAll(_queryParams('', 'include_retired', includeRetired));
    }
    if (places != null) {
      queryParams.addAll(_queryParams('', 'places', places));
    }
    if (inside != null) {
      queryParams.addAll(_queryParams('', 'inside', inside));
    }
    if (own != null) {
      queryParams.addAll(_queryParams('', 'own', own));
    }

    if (authorization != null) {
      headerParams[r'authorization'] = parameterToString(authorization);
    }
    if (xWorkspaceId != null) {
      headerParams[r'X-Workspace-Id'] = parameterToString(xWorkspaceId);
    }

    const contentTypes = <String>[];


    return apiClient.invokeAPI(
      path,
      'GET',
      queryParams,
      postBody,
      headerParams,
      formParams,
      contentTypes.isEmpty ? null : contentTypes.first,
    );
  }

  /// List Assets
  ///
  /// Parameters:
  ///
  /// * [String] schemaUid:
  ///
  /// * [bool] includeSubtypes:
  ///   With schema_uid: also the records of every type below it.
  ///
  /// * [String] q:
  ///   Only records whose key, name, a label (a QR code, a barcode, a former key, an alias), serial, inventory number or MAC contains this, ignoring case.
  ///
  /// * [String] sort:
  ///
  /// * [String] order:
  ///
  /// * [int] limit:
  ///   A page of at most this many, with the total in X-Total-Count. Without it, every record (deleted and retired ones are not left out).
  ///
  /// * [int] offset:
  ///
  /// * [bool] includeRetired:
  ///   A page also holds retired and merged records.
  ///
  /// * [bool] places:
  ///   Only places: Location and every type below it (a building, a room, an area, a rack) — to choose where something is.
  ///
  /// * [String] inside:
  ///   Only records placed inside this place, however deep (in its rooms, their racks…).
  ///
  /// * [bool] own:
  ///   Only this workspace's own records: not those other workspaces share (a shared catalogue's vendors and product models).
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<List<AssetOut>?> listAssets({ String? schemaUid, bool? includeSubtypes, String? q, String? sort, String? order, int? limit, int? offset, bool? includeRetired, bool? places, String? inside, bool? own, String? authorization, String? xWorkspaceId, }) async {
    final response = await listAssetsWithHttpInfo( schemaUid: schemaUid, includeSubtypes: includeSubtypes, q: q, sort: sort, order: order, limit: limit, offset: offset, includeRetired: includeRetired, places: places, inside: inside, own: own, authorization: authorization, xWorkspaceId: xWorkspaceId, );
    if (response.statusCode >= HttpStatus.badRequest) {
      throw ApiException(response.statusCode, await _decodeBodyBytes(response));
    }
    // When a remote server returns no body with a status of 204, we shall not decode it.
    // At the time of writing this, `dart:convert` will throw an "Unexpected end of input"
    // FormatException when trying to decode an empty string.
    if (response.body.isNotEmpty && response.statusCode != HttpStatus.noContent) {
      final responseBody = await _decodeBodyBytes(response);
      return (await apiClient.deserializeAsync(responseBody, 'List<AssetOut>') as List)
        .cast<AssetOut>()
        .toList(growable: false);

    }
    return null;
  }

  /// Update Asset
  ///
  /// Note: This method returns the HTTP [Response].
  ///
  /// Parameters:
  ///
  /// * [String] uid (required):
  ///
  /// * [AssetUpdate] assetUpdate (required):
  ///
  /// * [String] ifMatch:
  ///   The version read (flutter-app-design §3.3)
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<Response> updateAssetWithHttpInfo(String uid, AssetUpdate assetUpdate, { String? ifMatch, String? authorization, String? xWorkspaceId, }) async {
    // ignore: prefer_const_declarations
    final path = r'/v1/assets/{uid}'
      .replaceAll('{uid}', uid);

    // ignore: prefer_final_locals
    Object? postBody = assetUpdate;

    final queryParams = <QueryParam>[];
    final headerParams = <String, String>{};
    final formParams = <String, String>{};

    if (ifMatch != null) {
      headerParams[r'If-Match'] = parameterToString(ifMatch);
    }
    if (authorization != null) {
      headerParams[r'authorization'] = parameterToString(authorization);
    }
    if (xWorkspaceId != null) {
      headerParams[r'X-Workspace-Id'] = parameterToString(xWorkspaceId);
    }

    const contentTypes = <String>['application/json'];


    return apiClient.invokeAPI(
      path,
      'PUT',
      queryParams,
      postBody,
      headerParams,
      formParams,
      contentTypes.isEmpty ? null : contentTypes.first,
    );
  }

  /// Update Asset
  ///
  /// Parameters:
  ///
  /// * [String] uid (required):
  ///
  /// * [AssetUpdate] assetUpdate (required):
  ///
  /// * [String] ifMatch:
  ///   The version read (flutter-app-design §3.3)
  ///
  /// * [String] authorization:
  ///
  /// * [String] xWorkspaceId:
  Future<AssetOut?> updateAsset(String uid, AssetUpdate assetUpdate, { String? ifMatch, String? authorization, String? xWorkspaceId, }) async {
    final response = await updateAssetWithHttpInfo(uid, assetUpdate,  ifMatch: ifMatch, authorization: authorization, xWorkspaceId: xWorkspaceId, );
    if (response.statusCode >= HttpStatus.badRequest) {
      throw ApiException(response.statusCode, await _decodeBodyBytes(response));
    }
    // When a remote server returns no body with a status of 204, we shall not decode it.
    // At the time of writing this, `dart:convert` will throw an "Unexpected end of input"
    // FormatException when trying to decode an empty string.
    if (response.body.isNotEmpty && response.statusCode != HttpStatus.noContent) {
      return await apiClient.deserializeAsync(await _decodeBodyBytes(response), 'AssetOut',) as AssetOut;
    
    }
    return null;
  }
}
