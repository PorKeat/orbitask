export type CurrentUser = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
};

export type WorkspaceMemberOption = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: "OWNER" | "ADMIN" | "MEMBER" | null;
  isMember: boolean;
};

export type WorkspaceOption = {
  id: string;
  name: string;
  color: string;
  defaultBoardVisibility?: "PRIVATE" | "WORKSPACE" | "PUBLIC";
  defaultMethodology?:
    | "KANBAN"
    | "SCRUM"
    | "SCRUMBAN"
    | "AGILE"
    | "WATERFALL"
    | "HYBRID";
};

export type SidebarBoard = {
  id: string;
  name: string;
  coverPreset: string;
  coverType: "GRADIENT" | "IMAGE";
};

export type SidebarWorkspace = {
  id: string;
  name: string;
  color: string;
  logoImagePath: string | null;
  boards: SidebarBoard[];
};

export type KeycloakCandidate = {
  id: string;
  username: string;
  email: string;
  name: string;
  status: "available" | "member" | "invited";
};


export type AppNotification = {
  id: string;
  type: "MENTION" | "ASSIGNED" | "COMMENT";
  title: string;
  body: string | null;
  url: string;
  readAt: string | null;
  createdAt: string;
  actor: { name: string | null; image: string | null } | null;
};
