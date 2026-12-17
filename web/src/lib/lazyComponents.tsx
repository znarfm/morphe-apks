import { lazy } from "react";

export const loadSourcesBrowser = () =>
  import("../components/SourcesBrowser").then(({ SourcesBrowser }) => ({
    default: SourcesBrowser,
  }));

export const loadGlobalSettingsForm = () =>
  import("../components/GlobalSettingsForm").then(({ GlobalSettingsForm }) => ({
    default: GlobalSettingsForm,
  }));

export const loadAddAppModal = () =>
  import("../components/AddAppModal").then(({ AddAppModal }) => ({ default: AddAppModal }));

export const loadConfirmDialog = () =>
  import("../components/ConfirmDialog").then(({ ConfirmDialog }) => ({ default: ConfirmDialog }));

export const SourcesBrowser = lazy(loadSourcesBrowser);
export const GlobalSettingsForm = lazy(loadGlobalSettingsForm);
export const AddAppModal = lazy(loadAddAppModal);
export const ConfirmDialog = lazy(loadConfirmDialog);

export function prefetchOnHover<T>(load?: () => Promise<T>) {
  if (!load) {
    return {};
  }
  return {
    onPointerEnter: () => {
      void load();
    },
    onFocus: () => {
      void load();
    },
  };
}
