"use client";

import { use, useCallback, useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronRight,
  Save,
  Upload,
  FileText,
  Trash2,
  Calendar,
  Drama,
  Key,
  AlertTriangle,
  Users,
  Wrench,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { UploadProgressDialog } from "@/components/ui/upload-progress-dialog";
import axios from "axios";
import { SelectModel } from "@/components/agent-configuration/select-model";
import { SelectEmbedding } from "@/components/agent-configuration/select-embedding";
import { RoleEditor } from "@/components/agent-configuration/role-editor";
import { TestAgent } from "@/components/agent-configuration/test-agent-button";
import {
  AgentFunction,
  AgentUIState,
  agentsClient,
  DocumentMetadata,
  FunctionField,
  KNOWLEDGE_SCOPE_OPTIONS,
} from "../agent_data";
import { useAgentActions, useAgents } from "../agent_provider";
import AccessKeysPage from "@/components/agent-configuration/access-key-page";

import { DeleteAgent } from "@/components/agent-configuration/delete-agent-button";
import { CollaboratorsTab } from "@/components/agent-configuration/collaborators-tab";
import { UpdateEmbeddingsButton } from "@/components/agent-configuration/update-embeddings-button";

const CHAT_WEBSITE_URL =
  process.env.NEXT_PUBLIC_CHAT_WEBSITE_URL || "http://localhost:3001";
const RAGDOLL_BASE_URL =
  process.env.NEXT_PUBLIC_RAGDOLL_BASE_URL || "http://localhost:8000";
const COMMON_FUNCTION_FIELD_TYPES = [
  "string",
  "number",
  "integer",
  "boolean",
  "object",
  "array",
] as const;
const CUSTOM_FUNCTION_FIELD_TYPE = "__custom";

const getFunctionFieldTypeSelectValue = (type: string) =>
  COMMON_FUNCTION_FIELD_TYPES.includes(
    type as (typeof COMMON_FUNCTION_FIELD_TYPES)[number]
  )
    ? type
    : CUSTOM_FUNCTION_FIELD_TYPE;

const formatFunctionFieldSummary = (field: FunctionField) => {
  const fieldName = field.name || "unnamed";
  if (field.type === "array" && field.arrayItemType) {
    return `${fieldName}: array<${field.arrayItemType}>`;
  }
  return `${fieldName}: ${field.type || "custom"}`;
};

type UploadStatus = "queued" | "processing" | "complete" | "error" | "failed";
type ApiKeyUsage = "llm" | "embedding" | "both";

interface StoredApiKey {
  id: string;
  label: string;
  provider: string;
  usage: ApiKeyUsage;
  redacted_key: string;
}

export default function AgentConfigurationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { state } = useAgents();
  const { setAgent, setDocuments } = useAgentActions();
  const router = useRouter();
  const { id } = use(params);

  const agent = state.find(
    (agent) => agent.databaseId === id || agent.id === id
  );

  if (!agent) {
    return <div> Agent not found </div>;
  }

  // Load documents when the page opens
  useEffect(() => {
    // Only fetch if agent has a database ID and documents haven't been loaded yet
    if (agent.databaseId && agent.documents === null) {
      agentsClient
        .getDocumentsForAgent(agent.databaseId)
        .then((documents) => {
          setAgent(agent.id, (prev) => ({ ...prev, documents }));
        })
        .catch((error) => {
          console.error("Failed to load documents:", error);
          // Set to empty array on error so we don't keep retrying
          setAgent(agent.id, (prev) => ({ ...prev, documents: [] }));
        });
    }
  }, [agent.databaseId, agent.documents, agent.id, setAgent]);

  const registerUpdate = () => {
    const last_updated = new Date().toLocaleString("nb-NO", {
      dateStyle: "short",
      timeStyle: "short",
    });
    setAgent(agent.id, (prev) => ({
      ...prev,
      uploaded: false,
      lastUpdated: last_updated,
    }));
  };

  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Map<string, {
    fileName: string;
    status: UploadStatus;
    progressPercent: number;
    message: string;
    fakeProgress: number;
  }>>(new Map());
  const [embeddingError, setEmbeddingError] = useState<{
    show: boolean;
    title: string;
    message: string;
    fileName: string;
  }>({
    show: false,
    title: "",
    message: "",
    fileName: "",
  });
  const [activeTab, setActiveTab] = useState("description");
  const [useGraphSearch, setUseGraphSearch] = useState(false);
  const [apiKeys, setApiKeys] = useState<StoredApiKey[]>([]);
  const [apiKeysLoading, setApiKeysLoading] = useState(false);
  const [apiKeysError, setApiKeysError] = useState<string | null>(null);
  const [collapsedFunctionIds, setCollapsedFunctionIds] = useState<Set<string>>(
    new Set()
  );

  useEffect(() => {
    let cancelled = false;

    const loadApiKeys = async () => {
      setApiKeysLoading(true);
      setApiKeysError(null);
      try {
        const response = await fetch("/api/get-api-keys");
        if (!response.ok) {
          throw new Error(`Failed to fetch API keys (${response.status})`);
        }
        const text = await response.text();
        const data = text ? (JSON.parse(text) as StoredApiKey[]) : [];
        if (!cancelled) {
          setApiKeys(data);
        }
      } catch (error) {
        if (!cancelled) {
          setApiKeys([]);
          setApiKeysError(
            error instanceof Error ? error.message : "Failed to load API keys"
          );
        }
      } finally {
        if (!cancelled) {
          setApiKeysLoading(false);
        }
      }
    };

    void loadApiKeys();

    return () => {
      cancelled = true;
    };
  }, []);

  const llmCompatibleKeys = useMemo(
    () => apiKeys.filter((key) => key.usage !== "embedding"),
    [apiKeys]
  );

  const embeddingCompatibleKeys = useMemo(
    () => apiKeys.filter((key) => key.usage !== "llm"),
    [apiKeys]
  );

  // The stored key the agent references, if it is one of this user's keys
  // (a collaborator cannot see the owner's keys). A pasted key overrides it.
  const llmKeyId = agent.llmApiKey ? "" : (agent.llmApiKeyId ?? "");
  const embeddingKeyId = agent.embeddingApiKey
    ? ""
    : (agent.embeddingApiKeyId ?? "");

  const selectedLlmKey = useMemo(
    () => llmCompatibleKeys.find((key) => key.id === llmKeyId) ?? null,
    [llmCompatibleKeys, llmKeyId]
  );

  const selectedEmbeddingKey = useMemo(
    () =>
      embeddingCompatibleKeys.find((key) => key.id === embeddingKeyId) ?? null,
    [embeddingCompatibleKeys, embeddingKeyId]
  );

  const handleInputChange = (
    field: keyof AgentUIState,
    value: string | number | boolean | null
  ) => {
    registerUpdate();
    setAgent(agent.id, (prev) => ({ ...prev, [field]: value }));
  };

  const updateFunction = (
    functionId: string,
    update: (prev: AgentFunction) => AgentFunction
  ) => {
    registerUpdate();
    setAgent(agent.id, (prev) => ({
      ...prev,
      functions: prev.functions.map((functionConfig) =>
        functionConfig.id === functionId ? update(functionConfig) : functionConfig
      ),
    }));
  };

  const toggleFunctionCollapsed = (functionId: string) => {
    setCollapsedFunctionIds((prev) => {
      const next = new Set(prev);
      if (next.has(functionId)) {
        next.delete(functionId);
      } else {
        next.add(functionId);
      }
      return next;
    });
  };

  const addFunctionField = (functionId: string) => {
    updateFunction(functionId, (prev) => ({
      ...prev,
      requiredFields: [
        ...prev.requiredFields,
        {
          id: `field-${Date.now()}`,
          name: "",
          type: "string",
          arrayItemType: "",
        },
      ],
    }));
  };

  const updateFunctionField = (
    functionId: string,
    fieldId: string,
    update: Partial<Omit<FunctionField, "id">>
  ) => {
    updateFunction(functionId, (prev) => ({
      ...prev,
      requiredFields: prev.requiredFields.map((field) =>
        field.id === fieldId ? { ...field, ...update } : field
      ),
    }));
  };

  const deleteFunctionField = (functionId: string, fieldId: string) => {
    updateFunction(functionId, (prev) => ({
      ...prev,
      requiredFields: prev.requiredFields.filter((field) => field.id !== fieldId),
    }));
  };

  const addFunction = () => {
    registerUpdate();
    const functionId = `function-${Date.now()}`;
    setAgent(agent.id, (prev) => ({
      ...prev,
      functions: [
        ...prev.functions,
        {
          id: functionId,
          name: "",
          requiredFields: [],
          callInstructions: "",
          explanation: "",
          exampleOutput: "",
        },
      ],
    }));
    setCollapsedFunctionIds((prev) => {
      const next = new Set(prev);
      next.delete(functionId);
      return next;
    });
  };

  const addVelociraptorFunction = () => {
    registerUpdate();
    const functionId = `function-${Date.now()}`;
    setAgent(agent.id, (prev) => ({
      ...prev,
      functions: [
        ...prev.functions,
        {
          id: functionId,
          name: "velociraptor",
          requiredFields: [
            {
              id: `field-${Date.now()}`,
              name: "duration_seconds",
              type: "number",
              arrayItemType: "",
            },
          ],
          callInstructions:
            "Call this when the user asks to see a velociraptor or dinosaur animation.",
          explanation:
            "Displays a velociraptor animation in the external chat page.",
          exampleOutput:
            '{"name":"velociraptor","arguments":{"duration_seconds":3}}',
        },
      ],
    }));
    setCollapsedFunctionIds((prev) => {
      const next = new Set(prev);
      next.delete(functionId);
      return next;
    });
  };

  const deleteFunction = (functionId: string) => {
    registerUpdate();
    setAgent(agent.id, (prev) => {
      const functionToDelete = prev.functions.find(
        (functionConfig) => functionConfig.id === functionId
      );
      return {
        ...prev,
        functions: prev.functions.filter(
          (functionConfig) => functionConfig.id !== functionId
        ),
        roles: functionToDelete
          ? prev.roles.map((role) => ({
              ...role,
              functionAccess: (role.functionAccess ?? []).filter(
                (name) => name !== functionToDelete.name
              ),
            }))
          : prev.roles,
      };
    });
  };

  const handleLlmKeyChange = useCallback(
    (keyId: string) => {
      const key = llmCompatibleKeys.find((item) => item.id === keyId) ?? null;
      if (!key) return;

      // Sent as llm_api_key_id on save; the backend resolves the secret.
      registerUpdate();
      setAgent(agent.id, (prev) => ({
        ...prev,
        llmApiKeyId: key.id,
        llmApiKey: null,
        llmApiKeyInvalid: false,
      }));

      if (
        agent.model?.provider &&
        agent.model.provider.toLowerCase() !== key.provider.toLowerCase()
      ) {
        setAgent(agent.id, (prev) => ({ ...prev, model: null }));
      }
    },
    [agent.id, agent.model, llmCompatibleKeys, registerUpdate, setAgent]
  );

  const handleEmbeddingKeyChange = useCallback(
    (keyId: string) => {
      const key =
        embeddingCompatibleKeys.find((item) => item.id === keyId) ?? null;
      if (!key) return;

      // Sent as embedding_api_key_id on save; the backend resolves the secret.
      registerUpdate();
      setAgent(agent.id, (prev) => ({
        ...prev,
        embeddingApiKeyId: key.id,
        embeddingApiKey: null,
        embeddingApiKeyInvalid: false,
      }));

      if (agent.embeddingModel) {
        const currentProvider = agent.embeddingModel
          .split(":", 1)[0]
          ?.toLowerCase();
        if (currentProvider !== key.provider.toLowerCase()) {
          setAgent(agent.id, (prev) => ({ ...prev, embeddingModel: "" }));
        }
      }
    },
    [
      agent.embeddingModel,
      agent.id,
      embeddingCompatibleKeys,
      registerUpdate,
      setAgent,
    ]
  );

  const pollUploadStatus = useCallback(
    async ({
      taskId,
      tempId,
      fileName,
      agentId,
      backendAgentId,
    }: {
      taskId: string;
      tempId: string;
      fileName: string;
      agentId: string;
      backendAgentId: string;
    }) => {
      const wait = (ms: number) =>
        new Promise((resolve) => {
          setTimeout(resolve, ms);
        });

      if (!backendAgentId) {
        return;
      }

      let lastRealProgress = 0;
      let lastUpdateTime = Date.now();
      let fakeProgress = 10; // Start fake progress at 10%

      while (true) {
        try {
          const statusResponse = await axios.get("/api/upload-status", {
            params: { taskId },
          });

          if (statusResponse.status === 200) {
            const statusData = statusResponse.data;
            const rawTaskStatus: string | undefined = statusData.status;
            const taskStatus: UploadStatus =
              statusData.status === "queued" ||
              statusData.status === "processing" ||
              statusData.status === "complete" ||
              statusData.status === "error" ||
              statusData.status === "failed"
                ? statusData.status
                : "processing";
            const realProgress = statusData.progress_percent || 0;

            // Update fake progress only if real progress is advancing
            if (realProgress > lastRealProgress) {
              fakeProgress = realProgress;
              lastRealProgress = realProgress;
              lastUpdateTime = Date.now();
            } else if (taskStatus === 'processing') {
              // If real progress is stuck but still processing, advance fake progress
              const timeSinceLastUpdate = Date.now() - lastUpdateTime;
              if (timeSinceLastUpdate > 1000) {
                // Advance fake progress by 1-3% every second when stuck
                fakeProgress = Math.min(fakeProgress + Math.random() * 2 + 1, 95);
                lastUpdateTime = Date.now();
              }
            }

            // Use real progress if available, otherwise use fake progress
            const displayProgress = realProgress > 0 ? realProgress : fakeProgress;

            // Update progress for this specific upload (by tempId)
            setUploadProgress((prev) => {
              const newMap = new Map(prev);
              newMap.set(tempId, {
                fileName,
                status: taskStatus,
                progressPercent: displayProgress,
                fakeProgress,
                message: statusData.message || '',
              });
              return newMap;
            });

            const isCompleteStatus =
              rawTaskStatus === "complete" ||
              rawTaskStatus === "ready" ||
              rawTaskStatus === "processing_complete";

            if (isCompleteStatus) {
              const backendDocuments: DocumentMetadata[] =
                await agentsClient.getDocumentsForAgent(backendAgentId);

              const readyDoc: DocumentMetadata | undefined =
                backendDocuments.find((doc) =>
                  statusData.document_id
                    ? doc.id === statusData.document_id
                    : false
                ) ?? backendDocuments.find((doc) => doc.name === fileName);

              if (!readyDoc) {
                await wait(2000);
                continue;
              }

              // Keep showing 100% for a moment before removing
              setUploadProgress((prev) => {
                const newMap = new Map(prev);
                newMap.set(tempId, {
                  fileName,
                  status: 'complete',
                  progressPercent: 100,
                  fakeProgress: 100,
                  message: statusData.message || '',
                });
                return newMap;
              });

              // Remove from progress tracking after a short delay
              setTimeout(() => {
                setUploadProgress((prev) => {
                  const newMap = new Map(prev);
                  newMap.delete(tempId);
                  return newMap;
                });
              }, 1500);

              setDocuments(agentId, (prev) => {
                const readyDocsById = new Set(
                  backendDocuments
                    .map((doc) => doc.id)
                    .filter((value): value is string => Boolean(value))
                );
                const readyDocsByName = new Set(
                  backendDocuments
                    .map((doc) => doc.name)
                    .filter((value): value is string => Boolean(value))
                );

                const hydratedReadyDocs = backendDocuments.map((doc) => ({
                  ...doc,
                  status: "ready" as const,
                }));

                const placeholders = prev.filter((doc) => {
                  if (doc.id === tempId) {
                    return false;
                  }

                  if (doc.id && readyDocsById.has(doc.id)) {
                    return false;
                  }

                  if (readyDocsByName.has(doc.name)) {
                    return false;
                  }

                  return doc.status !== "ready";
                });

                return [...hydratedReadyDocs, ...placeholders];
              });

              return;
            }

            if (rawTaskStatus === "failed" || rawTaskStatus === "error") {
              setDocuments(agentId, (prev) =>
                prev.map((doc) =>
                  doc.id === tempId ? { ...doc, status: "error" as const } : doc
                )
              );

              setEmbeddingError({
                show: true,
                title: "Upload Failed",
                message:
                  statusData.message ||
                  "Document processing failed. Please try again.",
                fileName,
              });

              // Keep showing error for a moment before removing
              setTimeout(() => {
                setUploadProgress((prev) => {
                  const newMap = new Map(prev);
                  newMap.delete(tempId);
                  return newMap;
                });
              }, 1500);

              return;
            }
          }
        } catch (error) {
          console.error("Failed to poll upload status:", error);
          // Continue polling on transient errors
        }

        await wait(2000);
      }
    },
    [setDocuments, setEmbeddingError]
  );

  const handleFileUpload = useCallback(
    async (files: FileList) => {
      registerUpdate();

      // Create temporary IDs for UI tracking
      const tempIds = Array.from(files).map(
        (_, index) => `temp-${Date.now()}-${index}`
      );

      const newDocuments: DocumentMetadata[] = Array.from(files).map(
        (file, index) => ({
          id: tempIds[index],
          name: file.name,
          type: file.name.split(".").pop()?.toUpperCase() || "UNKNOWN",
          size: `${(file.size / 1024).toFixed(1)} KB`,
          uploadDate: new Date().toISOString().split("T")[0],
          status: "processing" as const,
        })
      );

      // Add documents to UI immediately
      setDocuments(agent.id, (prev) => [...prev, ...newDocuments]);

      // Upload each file to the backend
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const formData = new FormData();
        formData.append("file", file);
        formData.append("categories", "General Information"); // TODO: Replace with actual categories

        try {
          const response = await axios.post("/api/upload-document", formData, {
            params: { agentId: agent.id },
            validateStatus: () => true, // Don't throw on any status code
          });

          if (response.status !== 200) {
            const errorData = response.data || { detail: response.statusText };

            // Check if it's an embedding API error (401 or 400)
            if (response.status === 401) {
              // API Key authentication error
              setEmbeddingError({
                show: true,
                title: "Embedding API Authentication Failed",
                message:
                  errorData.detail ||
                  "The API key does not have access to the configured embedding model. Please verify your API key permissions.",
                fileName: file.name,
              });
            } else if (
              response.status === 400 &&
              errorData.detail?.includes("Embedding")
            ) {
              // Invalid embedding model error
              setEmbeddingError({
                show: true,
                title: "Invalid Embedding Model",
                message:
                  errorData.detail ||
                  "The configured embedding model is invalid or not found. Please check the agent's embedding model configuration.",
                fileName: file.name,
              });
            } else {
              // Generic error - show alert for any other error
              setEmbeddingError({
                show: true,
                title: "Upload Failed",
                message:
                  errorData.detail ||
                  `Failed to upload document: ${response.statusText}`,
                fileName: file.name,
              });
            }

            // Update document status to error
            setDocuments(agent.id, (prev) =>
              prev.map((doc) =>
                doc.id === tempIds[index]
                  ? { ...doc, status: "error" as const }
                  : doc
              )
            );
            return; // Stop processing this file
          }

          const result = response.data;
          console.log(`Successfully uploaded ${file.name}:`, result);

          const backendAgentId = agent.databaseId || agent.id;
          const taskId: string | undefined = result?.task_id;

          if (taskId) {
            void pollUploadStatus({
              taskId,
              tempId: tempIds[index],
              fileName: file.name,
              agentId: agent.id,
              backendAgentId,
            }).catch((error) =>
              console.error("Failed to track upload completion:", error)
            );
          } else if (backendAgentId) {
            // Fallback: refresh documents once if no task tracking information is returned
            try {
              const backendDocuments =
                await agentsClient.getDocumentsForAgent(backendAgentId);
              const readyDoc = backendDocuments.find(
                (doc) => doc.name === file.name
              );

              if (readyDoc) {
                setDocuments(agent.id, (prev) => {
                  const others = prev.filter(
                    (doc) => doc.id !== tempIds[index]
                  );
                  return [...others, { ...readyDoc, status: "ready" as const }];
                });
              }
            } catch (refreshError) {
              console.error(
                "Failed to refresh documents after upload:",
                refreshError
              );
            }
          }
        } catch (error) {
          console.error(`Failed to upload ${file.name}:`, error);

          // Show error dialog for network or other errors
          setEmbeddingError({
            show: true,
            title: "Upload Failed",
            message:
              error instanceof Error
                ? error.message
                : "An unexpected error occurred during upload.",
            fileName: file.name,
          });

          // Update document status to error
          setDocuments(agent.id, (prev) =>
            prev.map((doc) =>
              doc.id === tempIds[index]
                ? { ...doc, status: "error" as const }
                : doc
            )
          );
        }
      }
    },
    [
      agent.id,
      agent.databaseId,
      pollUploadStatus,
      setDocuments,
      setEmbeddingError,
    ]
  );

  const handleDocumentDelete = async (documentId: string) => {
    if (!documentId) {
      console.error("Cannot delete document: no ID provided");
      return;
    }

    // Confirm deletion
    if (
      !confirm(
        "Are you sure you want to delete this document? This action cannot be undone."
      )
    ) {
      return;
    }
    const prev_roles = agent.roles.map((role) => ({
      ...role,
      documentAccess: [...role.documentAccess],
    }));
    try {
      // Optimistically remove from UI
      setAgent(agent.id, (prev) => ({
        ...prev,
        documents:
          prev.documents &&
          prev.documents.filter((doc) => doc.id !== documentId),
        roles: prev.roles.map((role) => ({
          ...role,
          documentAccess: role.documentAccess.filter(
            (docId) => docId !== documentId
          ),
        })),
      }));

      // Call backend to delete
      await agentsClient.deleteDocument(documentId, agent.id);

      registerUpdate();
      console.log(`Successfully deleted document ${documentId}`);
    } catch (error) {
      console.error("Failed to delete document:", error);
      alert("Failed to delete document. Please try again.");

      // Reload documents to restore UI state
      if (agent.databaseId) {
        const documents = await agentsClient.getDocumentsForAgent(
          agent.databaseId
        );
        setAgent(agent.id, (prev) => ({
          ...prev,
          documents,
          roles: prev_roles,
        }));
      }
    }
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      const files = e.dataTransfer.files;
      if (files?.length) {
        handleFileUpload(files);
      }
    },
    [handleFileUpload]
  );

  const handleSave = () => {
    // TODO: Implement save functionality
    agentsClient
      .updateAgent(agent)
      .then((newAgent) => {
        setAgent(agent.id, (_) => newAgent);
        if (newAgent.databaseId !== agent.databaseId) {
          router.replace(`/agents/${newAgent.databaseId}`);
        }
        alert("Agent configuration saved!");
      })
      .catch((error) => {
        console.error("Failed to save agent:", error);
        alert(error instanceof Error ? error.message : "Failed to save agent");
      });
  };

  const handleTestAgent = () => {
    // Log the attempt
    console.log("Testing agent:", agent.name, "with ID:", agent.databaseId);

    try {
      // const chatUrl = `/chat?${params.toString()}`;
      const chatUrl = `${CHAT_WEBSITE_URL}/${agent.databaseId}`;
      window.open(chatUrl, "_blank");
    } catch (error) {
      console.error("Error launching chat:", error);
      alert("Failed to launch chat interface. Please try again.");
    }
  };

  // Check if there are documents not accessed by any role
  const unaccessedDocuments = useMemo(() => {
    if (!agent.documents || agent.documents.length === 0) return [];

    const accessedDocIds = new Set<string>();
    agent.roles.forEach((role) => {
      role.documentAccess.forEach((docId) => accessedDocIds.add(docId));
    });

    return agent.documents.filter(
      (doc) => doc.id && !accessedDocIds.has(doc.id)
    );
  }, [agent.documents, agent.roles]);

  const currentEmbeddingProvider =
    agent.embeddingModel?.split(":", 1)[0]?.toLowerCase() || null;
  const modelProvider = selectedLlmKey?.provider ?? agent.model?.provider ?? null;
  // Models are listed with the pasted key, or with the selected stored key by
  // id. A key only stored on the agent cannot be used: it is never sent back.
  const modelApiKey = agent.llmApiKey?.trim() || null;
  const modelApiKeyId = modelApiKey ? null : (selectedLlmKey?.id ?? null);
  const embeddingProvider =
    selectedEmbeddingKey?.provider ?? currentEmbeddingProvider;
  const embeddingApiKey = agent.embeddingApiKey?.trim() || null;
  const embeddingApiKeyId = embeddingApiKey
    ? null
    : (selectedEmbeddingKey?.id ?? null);

  const handlePastedKeyChange = (
    target: "llm" | "embedding",
    value: string
  ) => {
    registerUpdate();
    setAgent(agent.id, (prev) =>
      target === "llm"
        ? { ...prev, llmApiKey: value || null, llmApiKeyInvalid: false }
        : {
            ...prev,
            embeddingApiKey: value || null,
            embeddingApiKeyInvalid: false,
          }
    );
  };

  const renderStoredKeyState = (target: "llm" | "embedding") => {
    const isLlm = target === "llm";
    const invalid = isLlm
      ? agent.llmApiKeyInvalid
      : agent.embeddingApiKeyInvalid;
    const hasKey = isLlm ? agent.hasLlmApiKey : agent.hasEmbeddingApiKey;
    const pasted = isLlm ? modelApiKey : embeddingApiKey;
    const selected = isLlm ? selectedLlmKey : selectedEmbeddingKey;
    const referencedId = isLlm ? agent.llmApiKeyId : agent.embeddingApiKeyId;

    if (invalid) {
      return (
        <p className="text-destructive text-sm">
          The stored key can&apos;t be read. Re-enter it or pick another key.
        </p>
      );
    }
    if (pasted) {
      return (
        <p className="text-muted-foreground text-sm">
          The pasted key replaces the stored key when you save.
        </p>
      );
    }
    if (selected) return null;
    if (referencedId) {
      return (
        <p className="text-muted-foreground text-sm">
          Uses one of the agent owner&apos;s stored keys. Pick a key or paste
          one to change it.
        </p>
      );
    }
    if (hasKey) {
      return (
        <p className="text-muted-foreground text-sm">
          A key is stored for this agent and is kept when you save. Pick a
          stored key or paste one to change it or to list models.
        </p>
      );
    }
    return (
      <p className="text-muted-foreground text-sm">
        No key is stored for this agent.
      </p>
    );
  };

  // Determine temperature max based on model provider
  const tempMax = agent.model?.provider?.toLowerCase() === "idun" ? 2 : 1;

  // Clamp temperature if it exceeds the allowed max for the selected model
  useEffect(() => {
    if (typeof agent.temperature === "number" && agent.temperature > tempMax) {
      registerUpdate();
      setAgent(agent.id, (prev) => ({ ...prev, temperature: tempMax }));
    }
  }, [tempMax, agent.temperature, agent.id]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-2">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Edit Agent</h1>
            <p className="text-muted-foreground">
              Configure your agent&apos;s behavior and connections
            </p>
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          <TestAgent agent={agent} />
          <Button
            onClick={handleSave}
            className={
              agent.uploaded === false
                ? "animate-pulse shadow-lg ring-2 shadow-blue-500/60 ring-sky-500 ring-offset-2"
                : undefined
            }
          >
            <Save className="mr-2 h-4 w-4" />
            Upload Changes
          </Button>
          <DeleteAgent
            agent={agent}
            onSuccess={() => {
              router.push("/agents");
            }}
          />
        </div>
      </div>

      {agent.disabledByAdmin && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/20"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-500" />
          <div className="flex-1 space-y-1">
            <p className="text-sm font-medium text-red-800 dark:text-red-200">
              Disabled by an administrator
            </p>
            <p className="text-sm text-red-700 dark:text-red-300">
              Chat and access keys for this agent are blocked, and new access
              keys can&apos;t be created. You can still edit its configuration,
              documents and collaborators, revoke keys or delete it. Only an
              administrator can enable it again.
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <Tabs
        defaultValue="description"
        className="space-y-6"
        value={activeTab}
        onValueChange={setActiveTab}
      >
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="description" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Description
          </TabsTrigger>
          <TabsTrigger value="corpus" className="flex items-center gap-2">
            <Upload className="h-4 w-4" />
            Corpus
          </TabsTrigger>
          <TabsTrigger value="roles" className="flex items-center gap-2">
            <Drama className="h-4 w-4" />
            Roles
          </TabsTrigger>
          <TabsTrigger value="model" className="flex items-center gap-2">
            <Bot className="h-4 w-4" />
            Model
          </TabsTrigger>
          <TabsTrigger value="functions" className="flex items-center gap-2">
            <Wrench className="h-4 w-4" />
            Functions
          </TabsTrigger>
          <TabsTrigger
            value="collaborators"
            className="flex items-center gap-2"
            disabled={agent.databaseId.length < 5}
          >
            <Users className="h-4 w-4" />
            Collaborators
          </TabsTrigger>
          <TabsTrigger
            value="accesskeys"
            className="flex items-center gap-2"
            disabled={agent.databaseId.length < 5}
          >
            <Key className="h-4 w-4" />
            Access Keys
          </TabsTrigger>
        </TabsList>{" "}
        <TabsContent value="description">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>
                  Configure the basic settings for your agent
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Agent Name</Label>
                  <p className="text-muted-foreground text-sm">
                    The agent will not use this, it's just for your reference.
                  </p>
                  <Input
                    id="name"
                    value={agent.name}
                    onChange={(e) => handleInputChange("name", e.target.value)}
                    placeholder="Enter agent name"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <p className="text-muted-foreground text-sm">
                    The agent will not use this, it's just for your reference.
                  </p>
                  <Textarea
                    id="description"
                    value={agent.description}
                    onChange={(e) =>
                      handleInputChange("description", e.target.value)
                    }
                    placeholder="Describe what this agent does"
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="h-fit">
              <CardHeader>
                <CardTitle>General Agent Prompt</CardTitle>
                <CardDescription>
                  Overarching instructions for how every role in this agent
                  should behave. The agent will use what you write here
                  directly.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2">
                  <Textarea
                    id="system-prompt"
                    value={agent.systemPrompt}
                    onChange={(e) =>
                      handleInputChange("systemPrompt", e.target.value)
                    }
                    placeholder="Describe the roles common personality and behavior"
                    rows={6}
                    className={`min-h-[180px] ${
                      agent.systemPrompt.trim() === ""
                        ? "animate-pulse ring-2 ring-blue-400 ring-offset-2"
                        : ""
                    }`}
                  />
                </div>
              </CardContent>
            </Card>

            {/* TODO: Uncomment this UI if/when the functionallity is implemented in the backend */}

            {/* <Card>
              <CardHeader>
                <CardTitle>Agent Status</CardTitle>
                <CardDescription>
                  Control the agent&apos;s availability and features
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="status">Active</Label>
                  <Switch
                    id="status"
                    checked={agent.status === "active"}
                    onCheckedChange={(checked) =>
                      handleInputChange("status", checked ? "active" : "inactive")
                    }
                  />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="memory">Reference</Label>
                    <p className="text-xs text-muted-foreground">
                      Reference material in the corpus
                    </p>
                  </div>
                  <Switch
                    id="memory"
                    checked={agent.enableMemory}
                    onCheckedChange={(checked) => handleInputChange("enableMemory", checked)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="web-search">Web Search</Label>
                    <p className="text-xs text-muted-foreground">Search the web for information</p>
                  </div>
                  <Switch
                    id="web-search"
                    checked={agent.enableWebSearch}
                    onCheckedChange={(checked) => handleInputChange("enableWebSearch", checked)}
                  />
                </div>
              </CardContent>
            </Card> */}
          </div>
        </TabsContent>
        <TabsContent value="corpus">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Knowledge Base Documents</CardTitle>
                <CardDescription>
                  Upload and manage documents for this agent&apos;s knowledge
                  base
                </CardDescription>
                <UpdateEmbeddingsButton
                  agentId={agent.databaseId}
                  hasDocuments={(agent.documents?.length ?? 0) > 0}
                />
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Upload Area */}
                <div
                  className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                    dragActive
                      ? "border-primary bg-primary/5"
                      : "border-muted-foreground/25 hover:border-muted-foreground/50"
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <Upload className="text-muted-foreground mx-auto mb-4 h-12 w-12" />
                  <div className="space-y-2">
                    <p className="text-lg font-medium">
                      Drag and drop files here
                    </p>
                    <p className="text-muted-foreground text-sm">
                      or click to browse files
                    </p>
                    <input
                      type="file"
                      multiple
                      className="hidden"
                      id="file-upload"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          handleFileUpload(e.target.files);
                        }
                      }}
                      accept=".pdf,.doc,.docx,.txt,.md"
                    />
                    <Button
                      variant="outline"
                      onClick={() =>
                        document.getElementById("file-upload")?.click()
                      }
                      className="mt-4"
                    >
                      <Upload className="mr-2 h-4 w-4" />
                      Choose Files
                    </Button>
                  </div>
                  <p className="text-muted-foreground mt-4 text-xs">
                    Supported formats: PDF, DOC, DOCX, TXT, MD
                  </p>
                </div>

                {/* Warning for unaccessed documents */}
                {unaccessedDocuments.length > 0 && (
                  <div className="flex items-start gap-3 rounded-lg border border-yellow-200 bg-yellow-50 p-4 dark:border-yellow-800 dark:bg-yellow-950/20">
                    <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-yellow-600 dark:text-yellow-500" />
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                        {unaccessedDocuments.length} document
                        {unaccessedDocuments.length !== 1 ? "s are" : " is"} not
                        accessed by any role
                      </p>
                      <p className="text-sm text-yellow-700 dark:text-yellow-300">
                        Documents:{" "}
                        {unaccessedDocuments.map((doc, index) => (
                          <span key={doc.id || `unaccessed-${index}`}>
                            {index > 0 ? ", " : ""}
                            {doc.name}
                          </span>
                        ))}
                      </p>
                      <p className="text-sm text-yellow-700 dark:text-yellow-300">
                        Add a new role that has access to{" "}
                        {unaccessedDocuments.length !== 1
                          ? "these documents"
                          : "this document"}{" "}
                        or edit an existing role.{" "}
                        <button
                          onClick={() => setActiveTab("roles")}
                          className="cursor-pointer font-medium underline hover:text-yellow-900 dark:hover:text-yellow-100"
                        >
                          Go to roles page
                        </button>
                      </p>
                    </div>
                  </div>
                )}

                {/* Documents Table */}
                {agent.documents === null ? (
                  <div className="flex items-center justify-center rounded-lg border p-8">
                    <div className="text-muted-foreground">
                      Loading documents...
                    </div>
                  </div>
                ) : agent.documents.length > 0 ? (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium">
                      Uploaded Documents ({agent.documents.length})
                    </h4>
                    <div className="rounded-lg border">
                      <div className="bg-muted/50 grid grid-cols-5 gap-4 border-b p-3 text-sm font-medium">
                        <div>Name</div>
                        <div>Type</div>
                        <div>Size</div>
                        <div>Upload Date</div>
                        <div>Status</div>
                      </div>
                      {agent.documents.map((document, index) => {
                        const progress = uploadProgress.get(document.id || `document-${index}`);
                        const isProcessing = progress && progress.status === 'processing';
                        const hasError = progress && (progress.status === 'error' || progress.status === 'failed');

                        return (
                          <div
                            key={document.id || `document-${index}`}
                            className="space-y-2 border-b p-3 last:border-b-0"
                          >
                            <div className="grid grid-cols-5 items-center gap-4">
                              <div className="flex items-center gap-2">
                                <FileText className="text-muted-foreground h-4 w-4" />
                                <span
                                  className="truncate text-sm"
                                  title={document.name}
                                >
                                  {document.name}
                                </span>
                              </div>
                              <div>
                                <Badge variant="outline" className="text-xs">
                                  {document.type}
                                </Badge>
                              </div>
                              <div className="text-muted-foreground text-sm">
                                {document.size}
                              </div>
                              <div className="text-muted-foreground flex items-center gap-1 text-sm">
                                <Calendar className="h-3 w-3" />
                                {document.uploadDate}
                              </div>
                              <div className="flex items-center gap-1">
                                <Badge
                                  variant={
                                    document.status === "ready"
                                      ? "default"
                                      : document.status === "processing" || isProcessing
                                        ? "secondary"
                                        : "destructive"
                                  }
                                  className="text-xs"
                                >
                                  {isProcessing ? "processing" : document.status}
                                </Badge>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    document.id && handleDocumentDelete(document.id)
                                  }
                                  className="text-muted-foreground hover:text-destructive h-6 w-6 p-0"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>

                            {/* Inline Progress Bar */}
                            {(isProcessing || hasError) && progress && (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-muted-foreground">
                                    {progress.message}
                                  </span>
                                  <span className="font-medium">
                                    {progress.progressPercent}%
                                  </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-muted">
                                  <div
                                    className={`h-full transition-all duration-300 ${
                                      hasError
                                        ? "bg-red-500"
                                        : "bg-blue-500"
                                    }`}
                                    style={{
                                      width: `${progress.progressPercent}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center rounded-lg border p-8">
                    <div className="text-muted-foreground">
                      No documents uploaded yet.
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>RAG Retrieval Settings</CardTitle>
                <CardDescription>
                  Configure parameters for document retrieval and context
                  generation
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="graph-search-toggle">
                        Retrieval Mode
                      </Label>
                      <div className="flex items-center gap-3">
                        <span className="text-muted-foreground text-sm">
                          Hybrid
                        </span>
                        <Switch
                          id="graph-search-toggle"
                          checked={useGraphSearch}
                          onCheckedChange={setUseGraphSearch}
                          aria-describedby="graph-search-helper"
                        />
                        <span className="text-muted-foreground text-sm">
                          Graph
                        </span>
                      </div>
                    </div>
                    {useGraphSearch && (
                      <p
                        id="graph-search-helper"
                        className="rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800"
                      >
                        Not implemented.
                      </p>
                    )}
                  </div>
                </div>
                {/* add here */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="topK">Maximum Number of References</Label>
                    <span className="text-sm font-medium">{agent.topK}</span>
                  </div>
                  <input
                    id="topK"
                    type="range"
                    min="1"
                    max="20"
                    step="1"
                    value={agent.topK}
                    onChange={(e) =>
                      handleInputChange("topK", parseInt(e.target.value))
                    }
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 dark:bg-gray-700"
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="similarityThreshold">
                      Similarity Threshold
                    </Label>
                    <span className="text-sm font-medium">
                      {agent.similarityThreshold.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="similarityThreshold"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={agent.similarityThreshold}
                    onChange={(e) =>
                      handleInputChange(
                        "similarityThreshold",
                        parseFloat(e.target.value)
                      )
                    }
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 dark:bg-gray-700"
                  />
                  <p className="text-muted-foreground text-sm">
                    Minimum similarity score for retrieved documents (0.0-1.0)
                  </p>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="hybridSearchAlpha">Search Type</Label>
                    <span className="text-sm font-medium">
                      {agent.hybridSearchAlpha.toFixed(2)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <input
                      id="hybridSearchAlpha"
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={agent.hybridSearchAlpha}
                      onChange={(e) =>
                        handleInputChange(
                          "hybridSearchAlpha",
                          parseFloat(e.target.value)
                        )
                      }
                      className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 dark:bg-gray-700"
                    />
                    <div className="text-muted-foreground flex items-center justify-between text-sm">
                      <span>Keyword</span>
                      <span>Semantic</span>
                    </div>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    ({(agent.hybridSearchAlpha * 100).toFixed(0)}% semantic
                    search, {((1 - agent.hybridSearchAlpha) * 100).toFixed(0)}%
                    keyword search)
                  </p>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="contextAwareRetrieval">
                      Context-Aware Retrieval
                    </Label>
                    <Switch
                      id="contextAwareRetrieval"
                      checked={agent.contextAwareRetrieval}
                      onCheckedChange={(checked) =>
                        handleInputChange("contextAwareRetrieval", checked)
                      }
                    />
                  </div>
                  <p className="text-muted-foreground text-sm">
                    If disabled, only the latest message will be used for
                    retrieval.
                  </p>
                </div>
                <div className="space-y-3">
                  <Label htmlFor="knowledgeScope">Knowledge Source</Label>
                  <Select
                    value={agent.knowledgeScope}
                    onValueChange={(value) =>
                      handleInputChange("knowledgeScope", value)
                    }
                  >
                    <SelectTrigger id="knowledgeScope" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {KNOWLEDGE_SCOPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-muted-foreground text-sm">
                    Whether the agent may answer questions its documents
                    don&apos;t cover. Answers from general knowledge are never
                    presented as coming from the documents.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="roles">
          <RoleEditor
            documents={agent.documents ?? []}
            agent_id={agent.id}
            onChange={registerUpdate}
          />
        </TabsContent>
        <TabsContent value="collaborators">
          <CollaboratorsTab
            agentId={agent.databaseId || agent.id}
            onLeave={() => router.push("/agents")}
          />
        </TabsContent>
        <TabsContent value="accesskeys">
          <AccessKeysPage
            agentId={agent.id}
            disabledByAdmin={agent.disabledByAdmin}
          />
        </TabsContent>
        <TabsContent value="functions">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle>Function Calling</CardTitle>
                    <CardDescription>
                      Define external functions the LLM may request. Assign
                      function access per role in the Roles tab.
                    </CardDescription>
                  </div>
                  <Button onClick={addFunction}>
                    <Wrench className="mr-2 h-4 w-4" />
                    Add Function
                  </Button>
                  <Button variant="outline" onClick={addVelociraptorFunction}>
                    Add Velociraptor Test
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {agent.functions.length === 0 ? (
                  <div className="rounded-lg border p-8 text-center text-muted-foreground">
                    No functions configured yet.
                  </div>
                ) : (
                  agent.functions.map((functionConfig) => (
                    <Card key={functionConfig.id}>
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              toggleFunctionCollapsed(functionConfig.id)
                            }
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            {collapsedFunctionIds.has(functionConfig.id) ? (
                              <ChevronRight className="text-muted-foreground h-4 w-4 flex-shrink-0" />
                            ) : (
                              <ChevronDown className="text-muted-foreground h-4 w-4 flex-shrink-0" />
                            )}
                            <div className="min-w-0 space-y-1">
                              <CardTitle className="truncate text-base">
                                {functionConfig.name || "Unnamed function"}
                              </CardTitle>
                              <CardDescription className="truncate">
                                {functionConfig.requiredFields.length > 0
                                  ? functionConfig.requiredFields
                                      .map(formatFunctionFieldSummary)
                                      .join(", ")
                                  : "No required fields"}
                              </CardDescription>
                            </div>
                          </button>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">
                              {functionConfig.requiredFields.length} field
                              {functionConfig.requiredFields.length === 1
                                ? ""
                                : "s"}
                            </Badge>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteFunction(functionConfig.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      {!collapsedFunctionIds.has(functionConfig.id) && (
                        <CardContent className="space-y-4">
                        <div className="grid gap-2">
                          <Label>Name</Label>
                          <Input
                            value={functionConfig.name}
                            onChange={(event) =>
                              updateFunction(functionConfig.id, (prev) => ({
                                ...prev,
                                name: event.target.value
                                  .trim()
                                  .replace(/[^a-zA-Z0-9_-]/g, ""),
                              }))
                            }
                            placeholder="velociraptor"
                          />
                        </div>
                        <div className="grid gap-2">
                          <div className="flex items-center justify-between gap-3">
                            <Label>Required Fields</Label>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => addFunctionField(functionConfig.id)}
                            >
                              <Plus className="mr-2 h-4 w-4" />
                              Add Field
                            </Button>
                          </div>
                          <div className="space-y-3">
                            {functionConfig.requiredFields.length === 0 ? (
                              <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                                No required fields configured.
                              </div>
                            ) : (
                              functionConfig.requiredFields.map((field) => (
                                <div
                                  key={field.id}
                                  className="grid gap-3 rounded-md border p-3 md:grid-cols-[minmax(0,1fr)_180px_auto]"
                                >
                                  <div className="grid gap-2">
                                    <Label>Field name</Label>
                                    <Input
                                      value={field.name}
                                      onChange={(event) =>
                                        updateFunctionField(
                                          functionConfig.id,
                                          field.id,
                                          {
                                            name: event.target.value
                                              .trim()
                                              .replace(/[^a-zA-Z0-9_-]/g, ""),
                                          }
                                        )
                                      }
                                      placeholder="duration_seconds"
                                    />
                                  </div>
                                  <div className="grid gap-2">
                                    <Label>Data type</Label>
                                    <Select
                                      value={getFunctionFieldTypeSelectValue(
                                        field.type
                                      )}
                                      onValueChange={(value) =>
                                        updateFunctionField(
                                          functionConfig.id,
                                          field.id,
                                          {
                                            type:
                                              value ===
                                              CUSTOM_FUNCTION_FIELD_TYPE
                                                ? ""
                                                : value,
                                            arrayItemType:
                                              value === "array"
                                                ? field.arrayItemType || ""
                                                : "",
                                          }
                                        )
                                      }
                                    >
                                      <SelectTrigger>
                                        <SelectValue placeholder="Select type" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="string">
                                          string
                                        </SelectItem>
                                        <SelectItem value="number">
                                          number
                                        </SelectItem>
                                        <SelectItem value="integer">
                                          integer
                                        </SelectItem>
                                        <SelectItem value="boolean">
                                          boolean
                                        </SelectItem>
                                        <SelectItem value="object">
                                          object
                                        </SelectItem>
                                        <SelectItem value="array">
                                          array
                                        </SelectItem>
                                        <SelectItem
                                          value={CUSTOM_FUNCTION_FIELD_TYPE}
                                        >
                                          custom
                                        </SelectItem>
                                      </SelectContent>
                                    </Select>
                                    {getFunctionFieldTypeSelectValue(
                                      field.type
                                    ) === CUSTOM_FUNCTION_FIELD_TYPE && (
                                      <Input
                                        value={field.type}
                                        onChange={(event) =>
                                          updateFunctionField(
                                            functionConfig.id,
                                            field.id,
                                            {
                                              type: event.target.value,
                                              arrayItemType: "",
                                            }
                                          )
                                        }
                                        placeholder="Custom type"
                                      />
                                    )}
                                    {field.type === "array" && (
                                      <Input
                                        value={field.arrayItemType || ""}
                                        onChange={(event) =>
                                          updateFunctionField(
                                            functionConfig.id,
                                            field.id,
                                            {
                                              arrayItemType:
                                                event.target.value,
                                            }
                                          )
                                        }
                                        placeholder="Array item type (optional)"
                                      />
                                    )}
                                  </div>
                                  <div className="flex items-end">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        deleteFunctionField(
                                          functionConfig.id,
                                          field.id
                                        )
                                      }
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                          <p className="text-muted-foreground text-sm">
                            JSON argument fields the LLM must provide, including
                            the expected data type for each field.
                          </p>
                        </div>
                        <div className="grid gap-2">
                          <Label>Call Instructions</Label>
                          <Textarea
                            value={functionConfig.callInstructions}
                            onChange={(event) =>
                              updateFunction(functionConfig.id, (prev) => ({
                                ...prev,
                                callInstructions: event.target.value,
                              }))
                            }
                            placeholder="Call this when the user asks to see a velociraptor."
                            className="min-h-24"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>Explanation</Label>
                          <Textarea
                            value={functionConfig.explanation || ""}
                            onChange={(event) =>
                              updateFunction(functionConfig.id, (prev) => ({
                                ...prev,
                                explanation: event.target.value,
                              }))
                            }
                            placeholder="Optional explanation of what the external system will do."
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>Example Output</Label>
                          <Textarea
                            value={functionConfig.exampleOutput || ""}
                            onChange={(event) =>
                              updateFunction(functionConfig.id, (prev) => ({
                                ...prev,
                                exampleOutput: event.target.value,
                              }))
                            }
                            placeholder='{"name":"velociraptor","arguments":{"duration_seconds":3}}'
                            className="font-mono"
                          />
                        </div>
                        </CardContent>
                      )}
                    </Card>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="model">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Model Configuration</CardTitle>
                <CardDescription>
                  Configure the AI model and generation parameters
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {apiKeysError && (
                  <p className="text-destructive text-sm">{apiKeysError}</p>
                )}
                <div className="grid gap-2">
                  <Label htmlFor="llm-api-key">Language model API key</Label>
                  <Select
                    value={llmKeyId}
                    onValueChange={handleLlmKeyChange}
                    disabled={
                      apiKeysLoading || llmCompatibleKeys.length === 0
                    }
                  >
                    <SelectTrigger id="llm-api-key" className="w-full">
                      <SelectValue
                        placeholder={
                          apiKeysLoading
                            ? "Loading API keys..."
                            : llmCompatibleKeys.length === 0
                              ? "No compatible keys available"
                              : "Keep current key or select a replacement"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Available API keys</SelectLabel>
                        {llmCompatibleKeys.map((key) => (
                          <SelectItem key={key.id} value={key.id}>
                            {key.label} · {key.redacted_key}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Input
                    id="llm-api-key-paste"
                    type="password"
                    autoComplete="off"
                    placeholder="Or paste a new key for the current provider"
                    value={agent.llmApiKey ?? ""}
                    onChange={(e) =>
                      handlePastedKeyChange("llm", e.target.value)
                    }
                  />
                  {renderStoredKeyState("llm")}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="model">Model</Label>
                  <SelectModel
                    selectedModel={agent.model}
                    onChange={(model) => {
                      registerUpdate();
                      setAgent(agent.id, (a) => ({ ...a, model }));
                    }}
                    allowedProviders={
                      selectedLlmKey
                        ? [selectedLlmKey.provider]
                        : agent.model?.provider
                          ? [agent.model.provider]
                          : undefined
                    }
                    provider={modelProvider}
                    apiKey={modelApiKey}
                    apiKeyId={modelApiKeyId}
                    disabled={!modelApiKey && !modelApiKeyId}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="embedding-api-key">Embedding API key</Label>
                  <Select
                    value={embeddingKeyId}
                    onValueChange={handleEmbeddingKeyChange}
                    disabled={
                      apiKeysLoading || embeddingCompatibleKeys.length === 0
                    }
                  >
                    <SelectTrigger id="embedding-api-key" className="w-full">
                      <SelectValue
                        placeholder={
                          apiKeysLoading
                            ? "Loading API keys..."
                            : embeddingCompatibleKeys.length === 0
                              ? "No compatible keys available"
                              : "Keep current key or select a replacement"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Available API keys</SelectLabel>
                        {embeddingCompatibleKeys.map((key) => (
                          <SelectItem key={key.id} value={key.id}>
                            {key.label} · {key.redacted_key}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Input
                    id="embedding-api-key-paste"
                    type="password"
                    autoComplete="off"
                    placeholder="Or paste a new key for the current provider"
                    value={agent.embeddingApiKey ?? ""}
                    onChange={(e) =>
                      handlePastedKeyChange("embedding", e.target.value)
                    }
                  />
                  {renderStoredKeyState("embedding")}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="embedding-model">Embedding Model</Label>
                  <SelectEmbedding
                    selectedEmbedding={agent.embeddingModel}
                    onChange={(embedding) => {
                      registerUpdate();
                      setAgent(agent.id, (a) => ({
                        ...a,
                        embeddingModel: embedding ?? "",
                      }));
                    }}
                    allowedProviders={
                      selectedEmbeddingKey
                        ? [selectedEmbeddingKey.provider]
                        : currentEmbeddingProvider
                          ? [currentEmbeddingProvider]
                          : undefined
                    }
                    provider={embeddingProvider}
                    apiKey={embeddingApiKey}
                    apiKeyId={embeddingApiKeyId}
                    disabled={!embeddingApiKey && !embeddingApiKeyId}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="temperature">
                    Temperature: {agent.temperature}
                  </Label>
                  <input
                    id="temperature"
                    type="range"
                    min="0"
                    max={tempMax}
                    step="0.1"
                    value={agent.temperature}
                    onChange={(e) =>
                      handleInputChange(
                        "temperature",
                        parseFloat(e.target.value)
                      )
                    }
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200"
                  />
                  <div className="text-muted-foreground flex justify-between text-xs">
                    <span>Conservative</span>
                    <span>Creative</span>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="max-tokens">Max Tokens</Label>
                  <Input
                    id="max-tokens"
                    type="number"
                    value={agent.maxTokens}
                    onChange={(e) =>
                      handleInputChange("maxTokens", parseInt(e.target.value))
                    }
                    placeholder="Maximum response length"
                    min="1"
                    max="4000"
                  />
                </div>
                {/* <div className="grid gap-2">
                  <Label htmlFor="response-format">Response Format</Label>
                  <Select
                    value={agent.responseFormat}
                    onValueChange={(value) => handleInputChange("responseFormat", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select response format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">Text</SelectItem>
                      <SelectItem value="structured">Structured</SelectItem>
                    </SelectContent>
                  </Select>
                </div> */}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Embedding Error Alert Dialog */}
      <AlertDialog
        open={embeddingError.show}
        onOpenChange={(open) =>
          setEmbeddingError((prev) => ({ ...prev, show: open }))
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Upload className="text-destructive h-5 w-5" />
              {embeddingError.title}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <div>
                  <strong>File:</strong> {embeddingError.fileName}
                </div>
                <div className="text-sm">{embeddingError.message}</div>
                <div className="text-muted-foreground mt-2 text-xs">
                  <strong>What to check:</strong>
                  <ul className="mt-1 list-inside list-disc space-y-1">
                    <li>Verify API keys</li>
                    <li>
                      Ensure the API key has access to the embedding model:{" "}
                      <code className="bg-muted rounded px-1 py-0.5">
                        {agent.embeddingModel}
                      </code>
                    </li>
                  </ul>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() =>
                setEmbeddingError((prev) => ({ ...prev, show: false }))
              }
            >
              Understood
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
