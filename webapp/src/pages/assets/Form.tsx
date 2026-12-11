import { notify } from "../../lib/dialogs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { assetsApi, intakeApi, schemasApi, type AssistResult } from "../../api/client";
import { useCurrentWorkspaceId } from "../../api/useCurrentWorkspaceId";
import { AttributeFields, empty } from "../../components/AttributeFields";
import { finalFor, GuidedEntry } from "../../components/GuidedEntry";
import { emptyAddress, emptyPort, fromProposals, macLooksRight, NETWORK_KEYS, NetworkPanel, NetworkPortSection } from "../../components/NetworkPortSection";
import { portBody, ProposedPorts, type PortChoice } from "../../components/ProposedPorts";
import { portsFromModel, valuesFromModel } from "../../lib/modelPorts";
import type { PortAttributes } from "../../api/client";
import { SchemaBrowser, subtree } from "../../components/SchemaBrowser";
import { SchemaPicker } from "../../components/SchemaPicker";
import { effectiveAttributes, oneVendorField } from "../../lib/schemaAttributes";

import { DISPLAY_NAME } from "../../lib/assetPresentation";

export function AssetForm() {
  const { uid } = useParams<{ uid: string }>();
  const isEditing = !!uid;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const schemas = useQuery({ queryKey: ["schemas"], queryFn: schemasApi.list });
  const existing = useQuery({
    queryKey: ["assets", uid],
    queryFn: () => assetsApi.get(uid!),
    enabled: isEditing,
  });

  const [schemaUid, setSchemaUid] = useState(searchParams.get("schema_uid") ?? "");
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [attributes, setAttributes] = useState<Record<string, unknown>>({});
  const [isGlobal, setIsGlobal] = useState(false);
  const [assisted, setAssistedState] = useState<AssistResult | null>(null);
  const [port, setPort] = useState(emptyPort);
  const [address, setAddress] = useState(emptyAddress);
  // With the unit's own network fields (an IT unit): what is recorded beside it, from those fields.
  const [recordPort, setRecordPort] = useState(true);
  const [recordAddress, setRecordAddress] = useState(true);
  const [ports, setPorts] = useState<PortChoice[]>([]);
  // Where the listed ports come from: a file the assistant read, or the chosen Product model's components.
  const [portsFrom, setPortsFrom] = useState<"file" | "model" | null>(null);
  // What the assistant read for the network goes to the network section, ticked: the person may untick it.
  // The ports of a port table (a converter's serial ports) are listed apart, ticked too.
  const setAssisted = (r: AssistResult | null) => {
    setAssistedState(r);
    if (r?.companions?.length) {
      const next = fromProposals(r.companions, port, address);
      setPort(next.port);
      setAddress(next.address);
      // An IT unit keeps them as its own fields (the network panel), where still empty.
      const read: Record<string, string> = { mac: next.port.mac, ip: next.address.ip, hostname: next.address.hostname };
      setAttributes((prev) => {
        const out = { ...prev };
        for (const [k, val] of Object.entries(read)) if (val && empty(prev[k])) out[k] = val;
        return out;
      });
      const listed = r.companions.filter((c) => c.kind === "port" && !c.attributes.mac);
      if (listed.length) {
        setPorts(listed.map((c) => ({ ...c.attributes, on: c.selected })));
        setPortsFrom("file");
      }
    }
  };
  const [browsing, setBrowsing] = useState(false);
  const currentWorkspaceId = useCurrentWorkspaceId();
  const draft = { uid: uid ?? null, schema_uid: schemaUid, name, key, attributes };

  /** Values from the checklist or the assistant, by field name. */
  const apply = (values: Record<string, unknown>) => {
    for (const [field, value] of Object.entries(values)) {
      if (field === "schema_uid") setSchemaUid(String(value ?? ""));
      else if (field === "name") setName(String(value ?? ""));
      else if (field === "key") setKey(String(value ?? ""));
      else if (field.startsWith("attributes.")) {
        const k = field.slice(11);
        setAttributes((prev) => ({ ...prev, [k]: value }));
      }
    }
  };

  useEffect(() => {
    if (existing.data) {
      setSchemaUid(existing.data.schema_uid);
      setName(existing.data.name);
      setKey(existing.data.key);
      setAttributes(existing.data.attributes);
      setIsGlobal(existing.data.is_global);
    }
  }, [existing.data]);

  const objectSchemas = (schemas.data ?? []).filter((s) => (s.applies_to ?? "objects") === "objects");
  // The type chosen on the Assets page (issue #14): taken as it is; an abstract one (Location) is a choice among
  // its kinds — the only one, or the browser opened on them.
  const [within, setWithin] = useState<string | null>(null);
  const fromPage = searchParams.get("schema_uid");
  useEffect(() => {
    if (isEditing || !fromPage || !schemas.data) return;
    const chosen = objectSchemas.find((s) => s.uid === fromPage);
    if (!chosen || chosen.is_concrete !== false) return;
    const kinds = subtree(objectSchemas, chosen.uid).filter((s) => s.is_concrete !== false);
    if (kinds.length === 1) {
      setSchemaUid(kinds[0].uid);
    } else {
      setSchemaUid("");
      if (kinds.length) { setWithin(chosen.uid); setBrowsing(true); }
    }
  }, [fromPage, schemas.data, isEditing]); // eslint-disable-line react-hooks/exhaustive-deps
  // A record moved here with a type of the workspace it came from: that type cannot be used here, so its type is
  // chosen again (the same-named one here, suggested) — the one case an edit changes a type.
  const strayType = isEditing && !!existing.data && !!schemas.data &&
    !objectSchemas.some((s) => s.uid === existing.data!.schema_uid);
  const suggested = useRef(false);
  useEffect(() => {
    if (strayType && !suggested.current) {
      suggested.current = true;
      const same = objectSchemas.find((s) => s.name === existing.data!.type && s.is_concrete !== false);
      setSchemaUid(same?.uid ?? "");
    }
  }, [strayType]);  // eslint-disable-line react-hooks/exhaustive-deps
  const schema = schemas.data?.find((s) => s.uid === schemaUid);
  const attrDefs = effectiveAttributes(schema, schemas.data);
  // A Product model chosen fills what is recorded beside it — manufacturer and model as written — where empty.
  // A new unit is offered the ports its model's components list, unless a file already gave them.
  const modelGave = useRef<Record<string, unknown>>({});
  const [fromModel, setFromModel] = useState<{ name: string; fields: string[] } | null>(null);
  const fillRecorded = (modelUid: string) => {
    const keys = new Set(attrDefs.map((a) => a.key ?? a.name));
    assetsApi.get(modelUid).then((m) => {
      const a = (m.attributes ?? {}) as Record<string, unknown>;
      if (!isEditing && portsFrom !== "file") {
        const offered = portsFromModel(a.components);
        setPorts(offered);
        setPortsFrom(offered.length ? "model" : null);
      }
      // What the model says of every unit of it (number of ports, managed, PoE, height…), into the fields still
      // empty — or still holding what the previous model gave, so choosing another model follows it.
      const offered = valuesFromModel(a, keys);
      setAttributes((prev) => {
        const next = { ...prev };
        const given: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(offered)) {
          if (empty(prev[k]) || (k in modelGave.current && prev[k] === modelGave.current[k])) {
            next[k] = v;
            given[k] = v;
          }
        }
        if (keys.has("manufacturer") && !prev.manufacturer && a.vendor) next.manufacturer = a.vendor;
        if (keys.has("model") && !prev.model && (a.model_code || m.name)) next.model = a.model_code ?? m.name;
        modelGave.current = given;
        setFromModel({ name: m.name, fields: Object.keys(given) });
        return next;
      });
    }).catch(() => undefined);
  };
  // A model chosen — by hand, or by "Fill the form" — fills what it says; the model a record already had when it
  // was opened for editing changes nothing.
  const lastModel = useRef<unknown>(undefined);
  const pm = attributes.product_model;
  useEffect(() => {
    if (!schemaUid || (isEditing && !existing.data)) return;
    if (lastModel.current === undefined) {
      lastModel.current = isEditing
        ? ((existing.data?.attributes ?? {}) as Record<string, unknown>).product_model ?? null : null;
      if (isEditing) return;
    }
    if (pm === lastModel.current) return;
    lastModel.current = pm ?? null;
    if (typeof pm === "string" && pm) fillRecorded(pm);
    else setFromModel(null);
  }, [pm, schemaUid, attrDefs.length, existing.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // What a blank key becomes, from the workspace's key pattern.
  const nextKey = useQuery({
    queryKey: ["asset-next-key", schemaUid],
    queryFn: () => assetsApi.nextKey(schemaUid || undefined),
    enabled: !isEditing,
  });

  // Whether the chosen type is equipment on a network (the guide decides; nothing to ask for a pump).
  const offer = useQuery({
    queryKey: ["network-port-offer", schemaUid],
    queryFn: () => intakeApi.guide("asset", { schema_uid: schemaUid }),
    enabled: !isEditing && !!schemaUid,
    staleTime: 5 * 60_000,
    select: (g) => g.network_port,
  });
  const showNetwork = !isEditing && (!!offer.data?.offered || port.fromAssistant || address.fromAssistant);
  // An IT unit has its network fields itself: one panel asks them once, and records the port and address from them.
  const netKeys = attrDefs.map((a) => a.key ?? a.name).filter((k) => (NETWORK_KEYS as readonly string[]).includes(k));
  const unitNet = netKeys.length > 0;
  const netValue = (k: string) => (typeof attributes[k] === "string" ? (attributes[k] as string).trim() : "");
  const managed = attributes.is_managed !== false;
  const mgmtLabel = ports.find((p) => p.port_role === "management")?.port_label ?? "eth0";
  // Only for equipment on a network (the guide says so): an Address Record has these fields too, and no port.
  const onNetwork = !!offer.data?.offered;
  const unitPort = unitNet && onNetwork && !isEditing && recordPort && !!netValue("mac") && !!offer.data?.port_type_uid;
  const unitAddress = unitNet && onNetwork && !isEditing && recordAddress && managed && !!offer.data?.address_type_uid
    && !!(netValue("ip") || netValue("hostname") || netValue("fqdn"));

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (isEditing) {
        return assetsApi.update(uid!, { name, attributes, is_global: isGlobal,
                                        ...(strayType && schemaUid ? { schema_uid: schemaUid } : {}) },
                                existing.data?.workspace_id);
      }
      return assetsApi.create({
        uid: crypto.randomUUID(),
        schema_uid: schemaUid,
        // Blank: the server makes one from the workspace's key pattern.
        key: key.trim() || undefined,
        name,
        attributes,
        is_global: isGlobal,
        ...(unitPort || (!unitNet && showNetwork && port.on && offer.data?.port_type_uid !== null) || ports.some((p) => p.on)
          ? { ports: withNetworkPort(
              unitPort
                ? { port_label: mgmtLabel, port_kind: ports.find((p) => p.port_label === mgmtLabel)?.port_kind ?? "RJ45",
                    port_role: "management", mac: netValue("mac") }
                : !unitNet && showNetwork && port.on && offer.data?.port_type_uid !== null
                ? { port_label: port.port_label.trim() || "eth0", port_kind: port.port_kind, mac: port.mac.trim() || null }
                : null,
              ports.filter((p) => p.on).map(portBody)) }
          : {}),
        ...(unitAddress
          ? { addresses: [{ ip: netValue("ip") || null, hostname: netValue("hostname") || netValue("fqdn") || null }] }
          : !unitNet && showNetwork && address.on && (address.ip.trim() || address.hostname.trim())
          ? { addresses: [{ ip: address.ip.trim() || null, hostname: address.hostname.trim() || null }] }
          : {}),
      });
    },
    onSuccess: async (asset) => {
      // Which suggestions were kept or corrected: provenance, never a blocker.
      if (assisted) {
        await intakeApi.outcome(assisted.run_id, asset!.uid, finalFor(assisted, draft)).catch(() => undefined);
      }
      queryClient.invalidateQueries({ queryKey: ["assets"] });
      queryClient.invalidateQueries({ queryKey: ["asset-next-key"] });
      if (asset) notify(`Saved ${asset.name}${asset.key ? ` (${asset.key})` : ""}.`, "info");
      // Said to be in a place: its page asks whether to put it on that place's floor plan, if it has one.
      navigate(`/assets/${asset!.uid}${isEditing ? "" : "?onplan=ask"}`);
    },
  });

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold text-slate-900">
        {isEditing ? "Edit asset" : "New asset"}
      </h1>
      {!isEditing && (
        <p className="mt-1 text-sm text-slate-500">
          Describe it or photograph its nameplate, and the form fills itself; the checklist keeps the entry correct.
        </p>
      )}

      <div className="mt-2 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="mt-6 space-y-5"
      >
        <div>
          <div className="flex items-baseline justify-between">
            <label className="block text-sm font-medium text-slate-700">Type</label>
            {!isEditing && (
              <button
                type="button"
                onClick={() => setBrowsing(true)}
                className="text-xs text-indigo-600 hover:underline"
              >
                Browse all types
              </button>
            )}
          </div>
          <div className="mt-1">
            <SchemaPicker
              schemas={objectSchemas}
              value={schemaUid}
              onChange={(uid) => setSchemaUid(uid)}
              currentWorkspaceId={currentWorkspaceId}
              selectable={(s) => s.is_concrete !== false}
              placeholder="Type to search, e.g. ion pump, power supply…"
              inputClassName="w-full rounded border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              disabled={isEditing && !strayType}
            />
          </div>
          {strayType ? (
            <p role="status" className="mt-1 text-xs text-amber-800">
              Its type, {existing.data?.type}, belongs to the workspace it came from and cannot be used here: choose
              this workspace&apos;s{objectSchemas.some((s) => s.name === existing.data?.type) ? " (the same type here is suggested)" : ""}.
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              What kind of thing it is. The type decides the attributes below.
            </p>
          )}
          {browsing && (
            <SchemaBrowser
              schemas={objectSchemas}
              within={within}
              onPick={(s) => {
                setSchemaUid(s.uid);
                setBrowsing(false);
                setWithin(null);
              }}
              onClose={() => { setBrowsing(false); setWithin(null); }}
            />
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="asset-display-name" className="block text-sm font-medium text-slate-700">Local alias (optional)</label>
          <input id="asset-display-name" maxLength={160} value={typeof attributes[DISPLAY_NAME] === "string" ? attributes[DISPLAY_NAME] as string : ""}
            onChange={(e) => setAttributes((prev) => ({ ...prev, [DISPLAY_NAME]: e.target.value }))}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm"
            placeholder="Technical name or a recognizable equipment name" />
          <p className="mt-1 text-xs text-slate-500">The original name is shown in the browser, as supplied by Jira. This alias remains searchable and is used as a fallback only when the name is empty. Jira re-imports retain it.</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Key {!isEditing && <span className="font-normal text-slate-400">(optional)</span>}
          </label>
          <input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            disabled={isEditing}
            placeholder={nextKey.data ? `${nextKey.data.key}, made when you save` : "Made when you save"}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
          />
          <p className="mt-1 text-xs text-slate-500">
            {isEditing
              ? "A key does not change once given: labels and links carry it."
              : "Leave it blank for the next key of this workspace, or type the identifier on its label."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="is_global"
            checked={isGlobal}
            onChange={(e) => setIsGlobal(e.target.checked)}
          />
          <label htmlFor="is_global" className="text-sm text-slate-700">
            Global — visible and referenceable from every workspace (for what is meant to be shared: models, vendors, people, companies). Otherwise it stays in this workspace.
          </label>
        </div>

        {attrDefs.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-slate-700">Attributes</label>
            <div className="mt-2 rounded border border-slate-200 p-3">
              <AttributeFields attrs={oneVendorField(attrDefs, attributes, "form")
                                       .filter((a) => !(NETWORK_KEYS as readonly string[]).includes(a.key ?? a.name))}
                               values={attributes} onChange={(k, v) => {
                setAttributes((prev) => ({ ...prev, [k]: v }));
              }} />
              {fromModel && fromModel.fields.length > 0 && !empty(attributes.product_model) && (
                <p className="mt-2 text-xs text-slate-500" data-testid="from-model">
                  From {fromModel.name}:{" "}
                  {fromModel.fields.map((f) => attrDefs.find((d) => (d.key ?? d.name) === f)?.name ?? f).join(", ")} —
                  change any of them if this unit differs.
                </p>
              )}
            </div>
          </div>
        )}

        {unitNet ? (
          <NetworkPanel keys={netKeys} values={attributes} managed={managed} creating={!isEditing}
                        onChange={(k, v) => setAttributes((prev) => ({ ...prev, [k]: v }))}
                        portLabel={mgmtLabel} recordPort={recordPort} setRecordPort={setRecordPort}
                        recordAddress={recordAddress} setRecordAddress={setRecordAddress}
                        portAvailable={onNetwork && !!offer.data?.port_type_uid}
                        addressAvailable={onNetwork && !!offer.data?.address_type_uid}
                        read={port.fromAssistant || address.fromAssistant} />
        ) : showNetwork && (
          <NetworkPortSection port={port} setPort={setPort} address={address} setAddress={setAddress}
                              addressAvailable={!!offer.data?.address_type_uid || address.fromAssistant} />
        )}
        {!isEditing && (
          <ProposedPorts ports={ports}
                         {...(portsFrom === "model"
                           ? { title: "Its ports, from the Product model",
                               note: "As its model lists them: each ticked port becomes an Equipment Port record, “port of” this one." }
                           : {})}
                         onToggle={(i, on) => setPorts((all) => all.map((p, j) => (j === i ? { ...p, on } : p)))} />
        )}

        <div className="-mx-2 border-t border-slate-200 bg-white/95 px-2 py-2 backdrop-blur sm:sticky sm:bottom-0 sm:z-10" data-form-actions="">
        <button
          type="submit"
          disabled={saveMutation.isPending || !schemaUid || (unitNet ? !macLooksRight(netValue("mac"))
                                                                     : port.on && !macLooksRight(port.mac))}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saveMutation.isPending ? "Saving…" : "Save asset"}
        </button>
        </div>
        {saveMutation.isError && (
          <p className="text-sm text-red-600">{(saveMutation.error as Error).message}</p>
        )}
      </form>
      </div>
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <GuidedEntry kind="asset" draft={draft} onApply={apply} onAssist={setAssisted} />
      </aside>
      </div>
    </div>
  );
}


/** The network section's port (its MAC) and the listed ones: one port when they share a label — the model's
 *  eth0 with the MAC read for it — rather than two. */
type NetworkPort = Omit<PortAttributes, "mac"> & { mac: string | null };
function withNetworkPort(net: NetworkPort | null, listed: PortAttributes[]): (PortAttributes | NetworkPort)[] {
  if (!net) return listed;
  const same = listed.findIndex((p) => (p.port_label ?? "").toLowerCase() === (net.port_label ?? "").toLowerCase());
  if (same < 0) return [net, ...listed];
  return listed.map((p, i) => (i === same ? { ...p, ...(net.mac ? { mac: net.mac } : {}) } : p));
}
