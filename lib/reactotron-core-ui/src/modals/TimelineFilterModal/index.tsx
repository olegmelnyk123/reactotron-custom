import React, { FunctionComponent } from "react"
import styled from "styled-components"

import Modal from "../../components/Modal"
import Checkbox from "../../components/Checkbox"
import { CommandType } from "reactotron-core-contract"
import { DISPLAY_FILTER_PREFIX } from "../../utils/filterCommands"
import type { HiddenCommandKey } from "../../utils/filterCommands"

const GROUPS = [
  {
    // "Image" (Reactotron.image()) is unused today but kept: unlike Redux Action
    // / redux-saga Saga, which a MobX app can never emit, image logging is
    // something this app could plausibly turn on (e.g. debugging document or
    // photo capture), and it stays filterable if it does.
    name: "Informational",
    items: [
      { value: CommandType.Log, text: "Log" },
      { value: CommandType.Image, text: "Image" },
      { value: CommandType.Display, text: "Custom Display" },
    ],
  },
  {
    name: "General",
    items: [
      { value: CommandType.ClientIntro, text: "Connection" },
      { value: CommandType.Benchmark, text: "Benchmark" },
      { value: CommandType.ApiResponse, text: "API" },
    ],
  },
  {
    // The app's custom loggers all arrive as `display` commands tagged by an
    // emoji prefix, so each gets its own toggle here. "Custom Display" above
    // covers any display that isn't one of these.
    name: "Loggers",
    items: [
      { value: `${DISPLAY_FILTER_PREFIX}🌐`, text: "Network" },
      { value: `${DISPLAY_FILTER_PREFIX}🗄️`, text: "MobX Actions" },
      { value: `${DISPLAY_FILTER_PREFIX}📈`, text: "Analytics" },
      { value: `${DISPLAY_FILTER_PREFIX}🟣`, text: "Solitics" },
    ],
  },
  {
    name: "Async Storage",
    items: [{ value: CommandType.AsyncStorageMutation, text: "Mutations" }],
  },
  {
    // Redux "Action" (state.action.complete) and redux-saga "Saga"
    // (saga.task.complete) are intentionally omitted: this fork targets a MobX
    // app, which never emits them, so they were checkboxes over a permanently
    // empty stream. MobX actions surface in the dedicated MobX Actions tab.
    name: "State",
    items: [
      { value: CommandType.StateValuesChange, text: "Subscription Changed" },
      { value: CommandType.StateValuesResponse, text: "State Snapshot" },
    ],
  },
]

const BulkActionContainer = styled.div`
  margin-bottom: 20px;
`
const BulkAction = styled.span`
  cursor: pointer;
  color: ${(props) => props.theme.tag};
`

const GroupName = styled.div`
  font-size: 18px;
  margin: 10px 0;
  padding-bottom: 2px;
  border-bottom: 1px solid ${(props) => props.theme.highlight};
  color: ${(props) => props.theme.foregroundLight};
`

interface Props {
  isOpen: boolean
  onClose: () => void
  hiddenCommands: HiddenCommandKey[]
  setHiddenCommands: (hiddenCommands: HiddenCommandKey[]) => void
  // Warnings are a Log sub-type (level === "warn"), not a distinct CommandType,
  // so they get their own flag rather than living in hiddenCommands.
  hideWarnings: boolean
  setHideWarnings: (hideWarnings: boolean) => void
}

const TimelineFilterModal: FunctionComponent<Props> = ({
  isOpen,
  onClose,
  hiddenCommands,
  setHiddenCommands,
  hideWarnings,
  setHideWarnings,
}) => {
  const toggleAllOn = () => {
    // To turn everything on we need the list to be empty.
    setHiddenCommands([])
  }

  const toggleAllOff = () => {
    // To turn everything off we need the list to have all options.
    setHiddenCommands(
      GROUPS.reduce((itms, g) => {
        return [...itms, ...g.items.map((i) => i.value)]
      }, [])
    )
  }

  const buildCheckboxToggle = (value: HiddenCommandKey) => {
    const isSelected = hiddenCommands.indexOf(value) === -1

    return () => {
      if (isSelected) {
        setHiddenCommands([...hiddenCommands, value])
      } else {
        setHiddenCommands([...hiddenCommands.filter((f) => f !== value)])
      }
    }
  }

  return (
    <Modal title="Timeline Filter" isOpen={isOpen} onClose={onClose}>
      <BulkActionContainer>
        <BulkAction onClick={toggleAllOn}>Check all</BulkAction>
        <span> / </span>
        <BulkAction onClick={toggleAllOff}>Uncheck all</BulkAction>
      </BulkActionContainer>
      <div>
        {GROUPS.map((section, sectionIdx) => {
          const options = section.items.map((item, itemIdx) => {
            const isChecked = hiddenCommands.indexOf(item.value) === -1
            const onToggle = buildCheckboxToggle(item.value)

            return (
              <Checkbox key={itemIdx} label={item.text} onToggle={onToggle} isChecked={isChecked} />
            )
          })

          return (
            <div key={sectionIdx}>
              <GroupName>{section.name}</GroupName>
              {options}
              {section.name === "Informational" && (
                // Off by default: warnings are shown until this is checked.
                <Checkbox
                  label="Hide Warnings"
                  onToggle={() => setHideWarnings(!hideWarnings)}
                  isChecked={hideWarnings}
                />
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

export default TimelineFilterModal
